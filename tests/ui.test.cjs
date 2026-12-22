const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {tmpdir}=require('node:os');const {join}=require('node:path');
(async()=>{
 const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('console',m.text());});
 await page.addInitScript(()=>{class MockRecognition{constructor(){window.mockRecognition=this;}start(){this.onstart?.();}stop(){this.onend?.();}abort(){this.onend?.();}say(transcript){const r=[{transcript}];r.isFinal=true;this.onresult?.({resultIndex:0,results:[r]});this.onend?.();}}window.SpeechRecognition=MockRecognition;window.spoken=[];Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},getVoices(){return[]},speak(u){window.spoken.push(u.text);}}});});
 await page.goto(process.env.CALCULATOR_URL||'http://127.0.0.1:8765');await page.waitForFunction(()=>window.CalculatorEngine&&window.mockRecognition);
 await page.screenshot({path:join(tmpdir(),'voicecalc-basic.png'),fullPage:true});
 const click=async selector=>page.locator(selector).click();
 const expect=async val=>assert.equal(await page.locator('#result').textContent(),val);
 for(const key of ['2','+','3','*','4'])await click('#basicKeys [data-key="'+key+'"]');
 await click('[data-action=calculate]');await expect('14');
 await click('[data-key="+"]');await click('[data-key="6"]');await click('[data-action=calculate]');await expect('20');
 await click('[data-mode=scientific]');
 for(const [keys,answer] of [[['sin(','3','0',')'],'0.5'],[['tan(','4','5',')'],'1'],[['log(','1','0','0',')'],'2'],[['ln(','e',')'],'1'],[['mean(','1',',','2',',','3',')'],'2'],[['median(','1',',','2',',','9',')'],'2'],[['mod(','1','0',',','3',')'],'1']]){
   await click('[data-action=clear]');for(const k of keys)await click('[data-key="'+k+'"]');await click('[data-action=calculate]');await expect(answer);
 }
 await page.locator('#expression').fill('sin(30)+cos(60)');await page.locator('#expression').press('Enter');await expect('1');await page.waitForTimeout(500);
 await page.screenshot({path:join(tmpdir(),'voicecalc-science.png'),fullPage:true});
 assert((await page.locator('#stepsBox li').count())>2);assert(await page.locator('#mathPreview mjx-container').count());
 for(const [voice,answer] of [['square root of 81 plus 5','14'],['mean of ten and twenty and thirty','20'],['two billion plus three trillion','3002000000000'],['add five','3002000000005'],['what is sine of thirty','0.5'],['tangent of forty five','1'],['A trader bought 20 bags of rice for 5000 cedis and sold each bag for 300 cedis. What was the profit?','1000 cedis profit']]){
   await click('#voiceBtn');await page.evaluate(t=>window.mockRecognition.say(t),voice);await expect(answer);
 }
 assert((await page.evaluate(()=>window.spoken)).some(x=>x.includes('1000 cedis profit')));
 await click('#themeToggle');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await page.screenshot({path:join(tmpdir(),'voicecalc-light.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(tmpdir(),'voicecalc-mobile.png'),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile horizontal overflow');
 await page.setViewportSize({width:320,height:640});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'small mobile horizontal overflow');
 assert.deepEqual(errors,[]);console.log('UI click flows, keyboard input, scripted speech recognition/output, MathJax, history, themes, responsive sizing passed.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
