/* VoiceCalc UI — local computation first; optional remote tutor. */
(() => {
  "use strict";
  const $ = id=>document.getElementById(id);
  const input=$("expression"), result=$("result"), stepsBox=$("stepsBox"), voiceBtn=$("voiceBtn"), engine=window.CalculatorEngine;
  let mode="basic", angle="DEG", ans=null, current=null, afterResult=false, history=[], recognition=null, listening=false, version=0, controller=null;
  const store=(k,v)=>{try{localStorage.setItem("voicecalc.v10."+k,JSON.stringify(v));}catch{}};
  const load=(k,fallback)=>{try{return JSON.parse(localStorage.getItem("voicecalc.v10."+k))??fallback;}catch{return fallback;}};
  function status(s){$("voiceStatus").textContent=s;}
  function speak(s,force=false){
    if((!$("speechToggle").checked&&!force)||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
    const u=new SpeechSynthesisUtterance(String(s));
    u.lang="en-US";u.rate=.95;
    const voices=speechSynthesis.getVoices();
    const voice=voices.find(v=>v.lang==="en-US")||voices.find(v=>v.lang.startsWith("en"));
    if(voice)u.voice=voice;
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  function speakable(s){return String(s).replace(/\bpi\b/g,"pie").replace(/\*/g," times ").replace(/\^/g," to the power of ").replace(/\//g," divided by ").replace(/=/g," equals ").replace(/\bans\b/g,"previous answer");}
  function setTheme(theme){
    document.documentElement.dataset.theme=theme;
    $("themeIcon").textContent=theme==="dark"?"☀":"☾";
    $("themeToggle").setAttribute("aria-label","Switch to "+(theme==="dark"?"light":"dark")+" theme");
    store("theme",theme);
  }
  function setMode(next){
    mode=next==="scientific"?"scientific":"basic";
    document.querySelectorAll("[data-mode]").forEach(b=>{const on=b.dataset.mode===mode;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on);});
    $("scientificKeys").hidden=mode!=="scientific";document.querySelector(".key-zone").classList.toggle("science-mode",mode==="scientific");store("mode",mode);
  }
  function setAngle(next){
    angle=next==="RAD"?"RAD":"DEG";document.querySelectorAll("[data-angle]").forEach(b=>{const on=b.dataset.angle===angle;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on);});store("angle",angle);
  }
  function cancelRequest(){version++;if(controller){controller.abort();controller=null;}}
  function clearPreview(){const p=$("mathPreview");p.replaceChildren();}
  function preview(tex,stamp){
    clearPreview();
    if(!tex||!window.MathJax)return;
    Promise.resolve(MathJax.startup?.promise).then(()=>{
      if(stamp!==version||typeof MathJax.tex2svgPromise!=="function")return;
      return MathJax.tex2svgPromise(tex).then(node=>{if(stamp===version)$("mathPreview").replaceChildren(node);});
    }).catch(()=>{});
  }
  function showSteps(steps){
    stepsBox.replaceChildren();
    const list=document.createElement("ol");
    for(const text of steps){const li=document.createElement("li");li.textContent=String(text);list.append(li);}
    stepsBox.append(list);
  }
  function emptySteps(){
    stepsBox.replaceChildren();
    const div=document.createElement("div");div.className="empty-state";
    const icon=document.createElement("div");icon.className="empty-icon";icon.textContent="↳";icon.setAttribute("aria-hidden","true");
    const h=document.createElement("h3");h.textContent="Ready when you are";
    const p=document.createElement("p");p.textContent="Calculate an expression to see each operation and the final answer.";
    div.append(icon,h,p);stepsBox.append(div);
  }
  function resultText(text,error=false){
    result.textContent=text;result.classList.toggle("long",String(text).length>19);result.classList.toggle("error",error);
  }
  function setButtons(enabled){for(const id of ["copyResult","readResult","readSteps"])$(id).disabled=!enabled;}
  function renderHistory(){
    const panel=$("historyPanel");panel.replaceChildren();
    if(!history.length){const p=document.createElement("p");p.className="muted";p.textContent="No calculations yet.";panel.append(p);return;}
    history.forEach(h=>{
      const b=document.createElement("button");b.className="history-item";
      const expression=document.createElement("span");expression.textContent=h.expression;
      const answer=document.createElement("strong");answer.textContent=h.answer;
      b.append(expression,answer);b.addEventListener("click",()=>{cancelRequest();input.value=h.expression;afterResult=false;setAngle(h.angle||"DEG");clearPreview();resultText(h.answer);current={answer:h.answer,steps:h.steps,kind:"History"};ans=null;try{if(h.numeric)ans=engine.solve(h.numeric,{angle:h.angle}).value;}catch{}afterResult=true;showSteps(h.steps);$("resultSource").textContent="Saved calculation · "+(h.angle||"DEG");$("stepsSubtitle").textContent="From your history";setButtons(true);input.focus();});
      panel.append(b);
    });
  }
  function displayAnswer(r, source, stamp){
    if(stamp!==version)return;
    current=r;afterResult=true;
    ans=r.value??null;
    input.value=r.expression||source;resultText(r.answer);
    $("resultSource").textContent=r.kind+" · "+angle;
    $("stepsSubtitle").textContent=r.kind==="AI tutor"?"AI-generated explanation · verify independently":"Computed locally";
    showSteps(r.steps);setButtons(true);preview(r.tex,stamp);
    history.unshift({expression:input.value,answer:r.answer,steps:r.steps,angle,numeric:r.value==null?null:engine.fmt(r.value,true)});history=history.slice(0,30);store("history",history);renderHistory();
    speak(r.spokenAnswer||"The answer is "+speakable(r.answer));
  }
  function displayError(message,stamp){
    if(stamp!==version)return;
    current=null;afterResult=false;ans=null;clearPreview();resultText("Check input",true);
    $("resultSource").textContent="Not calculated";$("stepsSubtitle").textContent="Check the expression";
    showSteps([message,"Try a complete equation, a function such as sin(30), or a dataset such as mean([2,4,6])."]);setButtons(false);
    speak(message);
  }
  function isWordProblem(s,err){return /\b(?:unrecognized word|unknown symbol|unknown function|could not interpret|unexpected)\b/i.test(err.message)&&/\b[a-z]{3,}\b/i.test(s);}
  function calculate(source=input.value,fromVoice=false){
    cancelRequest();const stamp=version, raw=String(source).trim();if(!raw){displayError("Enter a calculation first.",stamp);return;}
    input.value=raw;afterResult=false;
    try{
      if(!engine)throw Error("The bundled math engine could not load. Check that the vendor folder is present.");
      const r=engine.solve(raw,{angle,ans,voice:fromVoice});
      if(ans!==null&&/\bans\b/.test(r.expression))r.expression=r.expression.replace(/\bans\b/g,"("+engine.fmt(ans,true)+")");
      displayAnswer(r,raw,stamp);
    }catch(error){
      if($("autoAI").checked&&$("apiEndpoint").value&&isWordProblem(raw,error))askAI(raw);
      else displayError(error.message||"Unable to calculate this expression.",stamp);
    }
  }
  const defaultEndpoint = ["localhost","127.0.0.1","::1"].includes(location.hostname)?"http://localhost:5000/solve-word-problem":"";
  async function askAI(problem=input.value){
    const text=String(problem).trim(),endpoint=$("apiEndpoint").value.trim();
    cancelRequest();const stamp=version;
    if(!text){displayError("Enter a word problem first.",stamp);return;}
    if(!endpoint){displayError("Open AI word-problem tutor and set your backend endpoint.",stamp);return;}
    try{
      const url=new URL(endpoint);
      if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)))throw Error("Use an HTTPS backend URL (HTTP is allowed only on localhost).");
      if(location.protocol==="https:"&&url.protocol==="http:")throw Error("Hosted calculators need a deployed HTTPS backend, not localhost.");
      controller=new AbortController();const requestController=controller;const timeout=setTimeout(()=>requestController.abort(),30000);
      input.value=text;resultText("Thinking…");clearPreview();setButtons(false);current=null;ans=null;afterResult=false;$("stepsSubtitle").textContent="Online AI tutor";$("resultSource").textContent="Sending problem to your configured backend";showSteps(["Analyzing the problem."]);
      try{
        const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({problem:text,angle}),signal:controller.signal});
        let data;try{data=await response.json();}catch{throw Error("The backend did not return JSON.");}
        if(!response.ok||data.error)throw Error(data.error||"Backend error "+response.status);
        if(typeof data.answer!=="string"||!Array.isArray(data.steps)||!data.steps.every(s=>typeof s==="string"))throw Error("The AI returned an invalid answer.");
        if(stamp!==version)return;
        $("aiStatus").textContent="AI answered. Check its reasoning before relying on it.";
        displayAnswer({expression:data.expression||text,answer:data.answer,steps:[...data.steps,"AI-generated result; independently verify the answer."],spokenAnswer:data.spokenAnswer,value:null,kind:"AI tutor"},text,stamp);
      }finally{clearTimeout(timeout);if(stamp===version)controller=null;}
    }catch(e){if(stamp!==version)return;const msg=e.name==="AbortError"?"The AI request timed out.":e instanceof TypeError?"Could not reach the backend. Check that it is running, its URL is correct, and CORS permits this site.":e.message;$("aiStatus").textContent=msg;displayError(msg,stamp);}
  }
  function clear(){
    cancelRequest();input.value="";ans=null;current=null;afterResult=false;clearPreview();resultText("0");$("resultSource").textContent="Ready to calculate";$("stepsSubtitle").textContent="Your working, explained.";emptySteps();setButtons(false);status("Ready for a new calculation.");
  }
  function edited(){cancelRequest();afterResult=false;clearPreview();current=null;setButtons(false);$("resultSource").textContent="Press = or Enter to calculate";}
  function insert(value){
    const continuing=/^(?:[+*/^%!-])/.test(value);
    if(afterResult){
      input.value=continuing&&ans!==null?"ans":"";
      input.selectionStart=input.selectionEnd=input.value.length;
    }
    const a=input.selectionStart,b=input.selectionEnd;
    input.setRangeText(value,a,b,"end");edited();
    // Do not open the on-screen keyboard when tapping keypad controls.
  }
  document.querySelectorAll("[data-key],[data-action],[data-template]").forEach(b=>{
    b.addEventListener("pointerdown",e=>e.preventDefault());
    b.addEventListener("click",()=>{
      if(b.dataset.key!==undefined)insert(b.dataset.key);
      else if(b.dataset.template){input.value=b.dataset.template;input.selectionStart=input.selectionEnd=input.value.length;edited();}
      else if(b.dataset.action==="calculate")calculate();
      else if(b.dataset.action==="clear"){clear();speak("Calculator cleared");}
      else if(b.dataset.action==="backspace"){
        if(afterResult){input.value="";edited();return;}
        const a=input.selectionStart,b=input.selectionEnd;
        if(a!==b)input.setRangeText("",a,b,"end");else if(a>0)input.setRangeText("",a-1,a,"end");
        edited();
      }
    });
  });
  input.addEventListener("input",edited);
  input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();calculate();}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){clear();if(listening)recognition?.abort();}});
  document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
  document.querySelectorAll("[data-angle]").forEach(b=>b.onclick=()=>setAngle(b.dataset.angle));
  document.querySelectorAll("[data-example]").forEach(b=>b.onclick=()=>{if(b.dataset.science)setMode("scientific");if(b.dataset.example.includes("sin("))setAngle("DEG");calculate(b.dataset.example);});
  $("speechToggle").checked=load("speak",true);$("speechToggle").onchange=()=>{store("speak",$("speechToggle").checked);if(!$("speechToggle").checked)window.speechSynthesis?.cancel();};
  $("themeToggle").onclick=()=>setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
  $("copyResult").onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(current.answer);status("Answer copied.");}catch{status("Clipboard unavailable. Select the answer to copy.");}};
  $("readResult").onclick=()=>current&&speak("The answer is "+speakable(current.answer),true);
  $("readSteps").onclick=()=>current&&speak(current.steps.map((s,i)=>"Step "+(i+1)+". "+speakable(s)).join(". "),true);
  $("clearHistory").onclick=()=>{history=[];store("history",[]);renderHistory();};
  $("apiEndpoint").value=load("endpoint",defaultEndpoint);$("autoAI").checked=load("autoAI",false);
  $("apiEndpoint").onchange=()=>store("endpoint",$("apiEndpoint").value.trim());
  $("autoAI").onchange=()=>store("autoAI",$("autoAI").checked);$("askAI").onclick=()=>askAI();
  function processVoice(text){
    const q=text.trim().toLowerCase().replace(/[.!?]+$/,"");
    status("Heard: “"+text+"”");
    if(/^(?:switch to )?(?:basic|normal) mode$/.test(q)){setMode("basic");speak("Basic mode");return;}
    if(/^(?:switch to )?scientific mode$/.test(q)){setMode("scientific");speak("Scientific mode");return;}
    if(/^(?:clear|clear all|clear calculator|reset)$/.test(q)){clear();speak("Calculator cleared");return;}
    if(/^(?:read|speak) (?:the )?steps$/.test(q)){if(current)speak(current.steps.join(". "),true);return;}
    if(/^(?:read|speak) (?:the )?answer$/.test(q)){if(current)speak("The answer is "+speakable(current.answer),true);return;}
    if(/^(?:use )?(?:degree|degrees|degree mode)$/.test(q)){setAngle("DEG");return;}
    if(/^(?:use )?(?:radian|radians|radian mode)$/.test(q)){setAngle("RAD");return;}
    if(/^(?:ask ai|explain with ai)\s+/.test(q)){askAI(text.replace(/^(?:ask ai|explain with ai)\s+/i,""));return;}
    calculate(text,true);
  }
  function setListening(on){listening=on;voiceBtn.classList.toggle("listening",on);voiceBtn.setAttribute("aria-pressed",on);$("voiceLabel").textContent=on?"Stop listening":"Speak calculation";}
  function setupVoice(){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){voiceBtn.disabled=true;status("Voice input is unavailable in this browser. Type a calculation instead.");return;}
    recognition=new SR();recognition.lang="en-US";recognition.continuous=false;recognition.interimResults=true;recognition.maxAlternatives=1;
    let hadFinal=false,hadError=false;
    recognition.onstart=()=>{hadFinal=false;hadError=false;setListening(true);status("Listening… speak your calculation.");};
    recognition.onresult=e=>{
      let interim="",final="";
      for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)final+=r[0].transcript;else interim+=r[0].transcript;}
      if(interim)status("Listening: "+interim);
      if(final&&!hadFinal){hadFinal=true;processVoice(final);}
    };
    recognition.onerror=e=>{
      hadError=true;setListening(false);
      const messages={"not-allowed":"Microphone permission denied. Allow microphone access in browser settings.","service-not-allowed":"Your browser blocked the speech service.","no-speech":"No speech detected. Tap the microphone and try again.","audio-capture":"No microphone detected.","network":"Speech service unavailable. Check your internet connection.","aborted":"Listening stopped."};
      status(messages[e.error]||"Voice recognition failed: "+e.error);
    };
    recognition.onend=()=>{setListening(false);if(!hadFinal&&!hadError)status("Tap to speak again.");};
    voiceBtn.onclick=()=>{if(listening){recognition.stop();return;}window.speechSynthesis?.cancel();try{recognition.start();}catch{status("Voice recognizer is busy. Try again.");}};
  }
  setTheme(load("theme","dark"));setMode(load("mode","basic"));setAngle(load("angle","DEG"));
  const old=load("history",[]);history=Array.isArray(old)?old.filter(h=>h&&typeof h.expression==="string"&&typeof h.answer==="string"&&Array.isArray(h.steps)).slice(0,30):[];renderHistory();setupVoice();
  if(!engine)displayError("Math engine failed to load. Re-extract the full ZIP including the vendor folder.",version);
})();
