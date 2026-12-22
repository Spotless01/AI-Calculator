/* Local mathematics engine. No API credentials, eval(), or imported function overrides. */
(function (root) {
  "use strict";
  const m = root.math, cas = root.nerdamer;
  m.config({number:"BigNumber", precision:128});
  const scalar = x => m.isBigNumber(x) || typeof x === "number" || m.isComplex(x);
  const bn = x => m.bignumber(x);
  const constants = new Set(["pi","e","i","ans"]);
  const variables = new Set(["x","y","z","t","a","b","c","n"]);
  const operators = new Set(["add","subtract","multiply","divide","pow","mod","unaryMinus","unaryPlus","factorial"]);
  const functions = new Set("sin cos tan asin acos atan sinh cosh tanh sqrt cbrt nthRoot log log10 ln log2 exp abs mod factorial mean median std variance min max sum prod round floor ceil gcd lcm combinations permutations det inv transpose trace norm".split(" "));
  const stats = new Set(["mean","median","std","variance","min","max","sum","prod"]);
  const fail = s => {throw new Error(s);};
  function fmt(v, exact=false) {
    if (m.isBigNumber(v)) {
      if (!v.isFinite()) return v.toString();
      if (v.isInteger() && v.e < 128) return v.toFixed(0);
      return m.format(v,{precision:exact?128:16, lowerExp:-8, upperExp:20});
    }
    if (Array.isArray(v)) return "["+v.map(x=>fmt(x,exact)).join(", ")+"]";
    if (m.isMatrix(v)) return fmt(v.toArray(),exact);
    if (m.isComplex(v)) return m.format(v,{precision:14});
    if (typeof v==="number") return m.format(v,{precision:15});
    return String(v);
  }
  function clean(s) {
    return s.trim().replace(/π/g,"pi").replace(/−/g,"-").replace(/×/g,"*").replace(/÷/g,"/").replace(/²/g,"^2").replace(/³/g,"^3")
      .replace(/√\s*\(/g,"sqrt(").replace(/√\s*(\d+(?:\.\d+)?)/g,"sqrt($1)").replace(/\bIn\s*\(/g,"ln(")
      .replace(/\bMOD\b/gi,"mod").replace(/(\d)mod(?=[\d(])/gi,"$1 mod ").replace(/\b(\d{1,3}(?:,\d{3})+)\b(?=\s*(?:million|billion|trillion|quadrillion|quintillion))/gi, x=>x.replace(/,/g,""));
  }
  function balance(s) {
    const stack=[];
    for (const ch of s) {
      if(ch==="("||ch==="[")stack.push(ch);
      else if(ch===")"||ch==="]") {
        if(stack.pop()!==(ch===")"?"(":"[")) fail("Check the order of your brackets.");
      }
    }
    return s+stack.reverse().map(x=>x==="("?")":"]").join("");
  }
  function parse(s, symbolic=false) {
    if(s.length>1500)fail("Expression is too long.");
    const node=m.parse(s);
    let count=0;
    node.traverse(n=>{
      if(++count>350)fail("Expression is too large.");
      if(n.isConstantNode){if(!scalar(n.value))fail("Only numeric constants are allowed.");}
      else if(n.isOperatorNode){if(!operators.has(n.fn))fail("Unsupported operator: "+n.op);}
      else if(n.isFunctionNode){if(!n.fn.isSymbolNode||!functions.has(n.fn.name))fail("Unknown function: "+n.name);}
      else if(n.isSymbolNode){if(!constants.has(n.name)&&!functions.has(n.name)&&!(symbolic&&variables.has(n.name)))fail("Unknown symbol: "+n.name);}
      else if(!n.isParenthesisNode&&!n.isArrayNode)fail("Unsupported mathematical syntax.");
    });
    return node;
  }
  const eqExact=(a,b)=>m.isBigNumber(a)?a.eq(b):m.isComplex(a)?a.re===Number(b)&&a.im===0:a===Number(b);
  function checkResult(v) {
    if(m.isMatrix(v)) checkResult(v.toArray());
    else if(Array.isArray(v))v.forEach(checkResult);
    else if(m.isBigNumber(v)&&(!v.isFinite()))fail("The result is undefined or infinite.");
    else if(typeof v==="number"&&!Number.isFinite(v))fail("The result is undefined or infinite.");
    else if(m.isComplex(v)&&(!Number.isFinite(v.re)||!Number.isFinite(v.im)))fail("The result is undefined or infinite.");
    return v;
  }
  function calculateNode(node, opts, steps) {
    const step = s => {if(steps.length<100)steps.push(s);};
    if(node.isConstantNode)return node.value;
    if(node.isSymbolNode){
      if(node.name==="ans"){if(opts.ans==null)fail("Calculate something first to use Ans.");return opts.ans;}
      if(node.name==="pi"||node.name==="e"||node.name==="i")return m[node.name];
      if(opts.vars && Object.hasOwn(opts.vars,node.name))return opts.vars[node.name];
      fail("Enter a value for "+node.name+" or use Solve.");
    }
    if(node.isParenthesisNode)return calculateNode(node.content,opts,steps);
    if(node.isArrayNode)return node.items.map(n=>calculateNode(n,opts,steps));
    const args=node.args.map(n=>calculateNode(n,opts,steps));
    const name=node.isOperatorNode?node.fn:node.fn.name;
    let value;
    const label=node.isOperatorNode? (args.length===1 ? (name==="factorial"?fmt(args[0])+"!":node.op+fmt(args[0])):fmt(args[0])+" "+node.op+" "+fmt(args[1])):name+"("+args.map(x=>fmt(x)).join(", ")+")";
    if(name==="pow" && scalar(args[1]) && !m.isComplex(args[1]) && Math.abs(Number(args[1]))>10000)fail("Power exceeds the calculation limit.");
    if(name==="factorial" && (!m.isInteger(args[0])||m.smaller(args[0],0)||m.larger(args[0],1000)))fail("Factorial requires a whole number from 0 to 1000.");
    if(["combinations","permutations"].includes(name)&&Number(args[0])>1000)fail("Combination/permutation limit is 1000.");
    if(name==="divide" && scalar(args[1]) && eqExact(args[1],0))fail("Division by zero is undefined.");
    if(["sin","cos","tan"].includes(name)){
      if(args.length!==1)fail(name+" expects one angle.");
      let angle=args[0];
      if(opts.angle!=="RAD"){
        if(!m.isComplex(angle)){
          angle=m.mod(angle,bn(360));
          if(name==="tan"&&eqExact(m.mod(angle,bn(180)),90))fail("Tangent is undefined at this angle.");
          if((name==="sin"&&eqExact(m.mod(angle,bn(180)),0))||(name==="cos"&&eqExact(m.mod(angle,bn(180)),90)))return step(label+" = 0"),bn(0);
          if(name==="tan"&&eqExact(m.mod(angle,bn(180)),45))return step(label+" = 1"),bn(1);
          if(name==="tan"&&eqExact(m.mod(angle,bn(180)),135))return step(label+" = -1"),bn(-1);
        }
        angle=m.divide(m.multiply(angle,m.pi),bn(180));
        step("Convert "+fmt(args[0])+"° to radians: angle × π / 180 = "+fmt(angle));
      }else if(name==="tan" && !m.isComplex(angle) && Math.abs(Number(m.cos(angle)))<1e-30)fail("Tangent is undefined at this angle.");
      value=m[name](angle);
    }else if(["asin","acos","atan"].includes(name)){
      if(args.length!==1)fail(name+" expects one value.");
      value=m[name](args[0]);
      if(opts.angle!=="RAD"){step("Inverse trigonometric result: "+fmt(value)+" radians. Convert to degrees by multiplying by 180/π.");value=m.divide(m.multiply(value,bn(180)),m.pi);}
    }else if(name==="log"||name==="ln"||name==="log10"){
      if(name==="log"&&args.length===2)value=m.log(args[0],args[1]);
      else{
        if(args.length!==1)fail(name+" expects one value (or log(value, base)).");
        value=name==="ln"?m.log(args[0]):m.log10(args[0]);
        step(name==="ln"?"Use the natural logarithm, base e.":"Use the common logarithm, base 10.");
      }
    }else if(stats.has(name)){
      const sample=args.flat(Infinity);
      if(!sample.length||sample.some(x=>!scalar(x)||m.isComplex(x)))fail("Enter a nonempty list of real numbers.");
      const list=sample.slice().sort((a,b)=>m.compare(a,b)); 
      if(name==="mean"){const sum=m.sum(sample); value=m.divide(sum,bn(sample.length));step("Sum = "+fmt(sum)+"; count = "+sample.length+". Divide sum by count.");}
      else if(name==="median"){value=m.median(sample);step("Sorted values: "+list.map(x=>fmt(x)).join(", ")+". "+(list.length%2?"Select the middle value.":"Average the two middle values."));}
      else if(name==="variance"||name==="std"){
        if(sample.length<2)fail("Sample variance and standard deviation require at least two values.");
        const mean=m.mean(sample), squares=sample.map(x=>m.pow(m.subtract(x,mean),2)), sum=m.sum(squares), variance=m.divide(sum,bn(sample.length-1));
        step("Mean = "+fmt(mean));step("Squared deviations: "+squares.map(x=>fmt(x)).join(", "));step("Sum of squared deviations = "+fmt(sum)+". Divide by n − 1 = "+(sample.length-1)+" for sample variance: "+fmt(variance));
        value=name==="std"?m.sqrt(variance):variance;
        if(name==="std")step("Take the square root of the sample variance.");
      }else {value=m[name](sample);if(name==="min"||name==="max")step("Sorted values: "+list.map(x=>fmt(x)).join(", "));}
    }else{
      value=m[name](...args);
    }
    checkResult(value);step(label+" = "+fmt(value));return value;
  }
  function result(expr,value,steps,kind="Local math"){
    const answer=fmt(value);
    if(m.isBigNumber(value)&&(!value.isInteger()||value.e>=128)&&!m.equal(value,bn(answer)))steps.push("Displayed answer rounded to 16 significant digits; internal precision is up to 128 digits.");
    return {expression:expr,answer,value,steps:[...steps,"Answer: "+answer],kind,tex: null};
  }
  function numeric(expr,opts){
    const node=parse(expr);
    const steps=[];
    const value=calculateNode(node,opts,steps);
    checkResult(value);
    const out=result(expr,value,steps);
    try {out.tex=node.toTex({parenthesis:"auto",handler:(n,o)=>{if(n.isFunctionNode&&n.name==="log")return "\\log_{"+(n.args.length===2?n.args[1].toTex(o):"10")+"}\\left("+n.args[0].toTex(o)+"\\right)";if(n.isFunctionNode&&n.name==="ln")return "\\ln\\left("+n.args[0].toTex(o)+"\\right)";}});}catch{}
    return out;
  }
  const allowedCAS = /^(solve|expand|factor|simplify|diff|differentiate|derivative|integrate|integral|defint|limit)\b/i;
  function symbolic(expr, opts){
    if(!cas)fail("Symbolic engine could not load.");
    if(expr.length>300)fail("Symbolic expression is too long.");
    let eq=expr.replace(/^solve\s*/i,"").trim();
    if(/^solve\(/i.test(expr)&&fullyWrapped(eq))eq=eq.slice(1,-1);
    if(eq.includes("=")){
      const parts=eq.split("=");
      if(parts.length!==2||parts.some(x=>!x.trim()))fail("Enter a single equation with two sides.");
      if(opts.ans!=null&&/\bans\b/i.test(eq))fail("Use explicit values in equations.");
      const nodes=parts.map(p=>parse(p,true));
      const names=new Set();
      nodes.forEach(p=>p.traverse(n=>{if(n.isSymbolNode&&variables.has(n.name))names.add(n.name);}));
      if(names.size!==1)fail("Enter an equation with exactly one unknown.");
      const variable=[...names][0];
      const normalized=nodes.map(casSyntax).join("=");
      let roots=cas.solveEquations(normalized,variable).map(String);
      const steps=["Original equation: "+eq,"Rearrange: ("+parts[0]+") − ("+parts[1]+") = 0."];
      // Exact polynomial coefficients via symbolic derivatives, not two-point guessing.
      try {
        const f=cas("expand(("+casSyntax(nodes[0])+")-("+casSyntax(nodes[1])+"))").toString();
        const d=cas("diff("+f+","+variable+")").toString();
        const dd=cas("diff("+d+","+variable+")").toString();
        const eval0=x=>cas(x,{[variable]:0}).toString();
        if(dd==="0"&&!new RegExp("\\b"+variable+"\\b").test(d)){
          const a=d,b=eval0(f);
          steps.push("Linear form: "+a+"·"+variable+" + ("+b+") = 0.");
          if(a!=="0")steps.push("Isolate "+variable+": −("+b+") / ("+a+").");
        }else if(!new RegExp("\\b"+variable+"\\b").test(dd)){
          const a=cas("("+dd+")/2").toString(),b=eval0(d),c=eval0(f), disc=cas("("+b+")^2-4*("+a+")*("+c+")").toString();
          steps.push("Quadratic coefficients: a = "+a+", b = "+b+", c = "+c+".","Discriminant b² − 4ac = "+disc+".","Apply the quadratic formula: (−b ± √(b²−4ac))/(2a).");
        } else steps.push("Use the symbolic solver to isolate the unknown.");
      }catch{steps.push("Use the symbolic solver to isolate the unknown.");}
      // Drop candidate roots that fail a numeric substitution. If not numerically checkable, disclose.
      const verified=[],unverified=[];
      for(const r of roots){
        try {
          const value=numeric(r.replace(/\blog\(/g,"ln("),{angle:"RAD"}).value;
          const values=nodes.map(n=>calculateNode(n,{angle:"RAD",vars:{[variable]:value}},[]));
          if(m.isComplex(values[0])||m.isComplex(values[1])||m.isComplex(value)){
            if(Number(m.abs(m.subtract(values[0],values[1])))<1e-9)verified.push(r);
          }else{
            const err=Number(m.abs(m.subtract(...values))),scale=Math.max(1,...values.map(x=>Math.abs(Number(x))));
            if(err<=1e-10*scale)verified.push(r);
          }
        }catch{unverified.push(r);}
      }
      roots=[...verified,...unverified];
      if(!roots.length)fail("No verified isolated solution found. An identity, contradiction, or unsupported equation may need a different approach.");
      if(verified.length)steps.push("Substitution confirms "+verified.map(x=>variable+" = "+x).join(", ")+".");
      if(unverified.length)steps.push("Some roots could not be independently checked; verify them against the original equation.");
      steps.push("CAS trigonometry uses radians; periodic equations may have additional solutions.");
      const answer=roots.map(r=>variable+" = "+r).join(" or ");
      return {expression:expr,answer,value:null,steps:[...steps,"Answer: "+answer],kind:"Symbolic algebra"};
    }
    const match=expr.match(allowedCAS);
    if(!match)fail("Use solve, simplify, expand, factor, diff or integrate for symbolic work.");
    let cmd=match[1].toLowerCase(),body=expr.slice(match[0].length).trim();
    cmd=({differentiate:"diff",derivative:"diff",integral:"integrate"})[cmd]||cmd;
    // Accept either command syntax or function syntax. Parse each argument before invoking CAS.
    if(fullyWrapped(body))body=body.slice(1,-1);
    const args=splitArgs(body);
    if(!args[0])fail("Enter an expression after "+cmd+".");
    args.forEach(a=>parse(a,true));
    if(["diff","integrate"].includes(cmd)&&args.length===1)args.push("x");
    if(["diff","integrate"].includes(cmd)&&!variables.has(args[1]))fail("Choose a variable, for example x.");
    if(cmd==="limit"&&args.length!==3)fail("Use limit(expression, x, point).");
    if(cmd==="defint"&&args.length!==4)fail("Use defint(expression, lower, upper, x).");
    if(["diff","integrate"].includes(cmd)&&args.length!==2)fail("Use "+cmd+"(expression, variable).");
    if(["expand","factor","simplify"].includes(cmd)&&args.length!==1)fail("Use "+cmd+"(expression).");
    const input=cmd+"("+args.map(a=>casSyntax(parse(a,true))).join(",")+")";
    const answerRaw=cas(input).toString();
    if(new RegExp("\\b"+cmd+"\\(").test(answerRaw))fail("The symbolic engine could not evaluate this "+cmd+".");
    const answer=answerRaw+(cmd==="integrate"?" + C":"");
    const step=[ "Input: "+input ];
    const power=args[0].match(/^([a-z])\s*\^\s*(\d+)$/);
    if(power&&power[1]===args[1]&&cmd==="diff")step.push("Power rule: d(xⁿ)/dx = n·xⁿ⁻¹.");
    else if(power&&power[1]===args[1]&&cmd==="integrate")step.push("Power rule: ∫xⁿ dx = xⁿ⁺¹/(n+1) + C.");
    else step.push("Apply "+cmd+" using the symbolic algebra engine (trigonometric arguments are in radians).");
    step.push("Answer: "+answer);
    return {expression:expr,answer,value:null,steps:step,kind:"Symbolic algebra"};
  }
  function casSyntax(node){
    if(node.isConstantNode)return node.value.toString();
    if(node.isSymbolNode)return node.name;
    if(node.isParenthesisNode)return "("+casSyntax(node.content)+")";
    if(node.isArrayNode)return "["+node.items.map(casSyntax).join(",")+"]";
    const a=node.args.map(casSyntax);
    if(node.isOperatorNode){
      if(a.length===1)return node.fn==="factorial"?"("+a[0]+")!":node.op+"("+a[0]+")";
      return "("+a[0]+")"+(node.implicit?"*":node.op)+"("+a[1]+")";
    }
    const name=node.fn.name;
    if(name==="ln")return "log("+a[0]+")";
    if(["log","log10","log2"].includes(name))return "(log("+a[0]+")/log("+(a[1]||(name==="log2"?"2":"10"))+"))";
    return name+"("+a.join(",")+")";
  }
  function fullyWrapped(s){if(!s.startsWith("(")||!s.endsWith(")"))return false;let d=0;for(let i=0;i<s.length;i++){if(s[i]==="(")d++;if(s[i]===")")d--;if(d===0&&i!==s.length-1)return false;}return d===0;}
  function splitArgs(s){let depth=0,part="",args=[];for(const c of s){if(c==="("||c==="[")depth++;if(c===")"||c==="]")depth--;if(c===","&&depth===0){args.push(part.trim());part="";}else part+=c;}args.push(part.trim());return args;}
  const small = Object.assign(Object.create(null),{zero:0,oh:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90});
  const scales={thousand:3,million:6,billion:9,trillion:12,quadrillion:15,quintillion:18,sextillion:21,septillion:24,octillion:27,nonillion:30,decillion:33};
  const numberWord=w=>Object.hasOwn(small,w)||Object.hasOwn(scales,w)||w==="hundred"||w==="point";
  function wordsToNumbers(s){
    s=s.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(one|two|three|four|five|six|seven|eight|nine)\b/g,"$1 $2");
    const ts=s.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z]+|[^\s]/g)||[],out=[];
    for(let i=0;i<ts.length;){
      if(!numberWord(ts[i])&&!/^\d/.test(ts[i])){out.push(ts[i++]);continue;}
      let total=bn(0),part=bn(0),consumed=false,complex=false,decimal=false;
      while(i<ts.length){
        const w=ts[i];
        if(/^\d/.test(w)){
          if(consumed&&!complex)break;
          if(consumed&&part.toString()!=="0")break;
          part=m.add(part,bn(w));consumed=true;i++;
          if(!Object.hasOwn(scales,ts[i])&&ts[i]!=="hundred")break;
        }else if(Object.hasOwn(small,w)){
          const val=small[w];
          if(consumed&&!complex&&!(Number(part)>=20&&Number(part)%10===0&&val<10))break;
          if(consumed&&complex&&Number(part)%100!==0&&!(Number(part)%10===0&&val<10))break;
          part=m.add(part,bn(val));consumed=true;i++;
        }else if(w==="hundred"){
          part=m.multiply(m.equal(part,0)?bn(1):part,bn(100));complex=true;consumed=true;i++;
        }else if(Object.hasOwn(scales,w)){
          total=m.add(total,m.multiply(m.equal(part,0)?bn(1):part,bn("1e"+scales[w])));part=bn(0);complex=true;consumed=true;i++;
        }else if(w==="and"&&complex&&numberWord(ts[i+1])){i++;}
        else if(w==="point"&&!decimal){
          decimal=true;i++;let fraction="";
          while(i<ts.length&&((Object.hasOwn(small,ts[i])&&small[ts[i]]<10)||/^\d+$/.test(ts[i]))){fraction+=Object.hasOwn(small,ts[i])?small[ts[i]]:ts[i];i++;}
          if(!fraction)fail("Say the digits after the decimal point.");
          part=m.add(part,bn("0."+fraction));consumed=true;
          if(!Object.hasOwn(scales,ts[i]))break;
        }else break;
      }
      out.push(fmt(m.add(total,part),true));
    }
    return out.join(" ");
  }
  function speech(source, hasAns=false) {
    let s=clean(source).toLowerCase().trim().replace(/[?!]+$/,"").replace(/\.$/,"");
    // Literal input is preserved, particularly scientific notation, brackets and commas.
    if(!/\s/.test(s)&&/^[\d\w.+\-*/^=(),[\]!%]+$/.test(s)){
      if(/^\d+(?:\.\d+)?$/.test(s)||/[()^*/=\[\]!%]/.test(s)||/^(pi|e|ans|[xyz])$/.test(s)) return s;
    }
    s=s.replace(/^(?:please\s+)?(?:what (?:is|are)\s+|can you\s+|calculate\s+|find\s+|evaluate\s+|compute\s+|give me\s+)+/,"")
      .replace(/^(?:the\s+)?(?:value|answer|result)\s+of\s+/,"").replace(/^the\s+/,"")
      .replace(/^(?:solve\s+)(?:the\s+)?(?:quadratic\s+|linear\s+)?(?:equation\s+)?(?:for\s+[xyz]\s*[:,]?\s*)?/,"solve ")
      .replace(/\bwith respect to\s+([xyz])\b/g,",$1")
      .replace(/\b(natural logarithm|natural log|log base e|l\s*n|ell en|ell n|el en)\b/g,"ln")
      .replace(/^in\s+(?:of\s+)?(?=\d|e\b|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b)/,"ln ").replace(/\b(common logarithm|common log|log base ten|log base 10|logarithm)\b/g,"log")
      .replace(/\b(square root|square route)\b/g,"sqrt").replace(/\bcube root\b/g,"cbrt")
      .replace(/\bcosine\b/g,"cos").replace(/\bsine\b/g,"sin").replace(/\btangent\b/g,"tan")
      .replace(/\b(?:pie|pi)\b/g,"pi").replace(/\beuler[’']?s? number\b/g,"e")
      .replace(/\b(average|arithmetic mean)\b/g,"mean").replace(/\bstandard deviation\b/g,"std")
      .replace(/\bminimum\b/g,"min").replace(/\bmaximum\b/g,"max").replace(/\babsolute value\b/g,"abs")
      .replace(/\b(open|left) (?:parenthesis|parentheses|bracket)\b/g,"(").replace(/\b(close|right) (?:parenthesis|parentheses|bracket)\b/g,")")
      .replace(/\bopen square bracket\b/g,"[").replace(/\bclose square bracket\b/g,"]")
      .replace(/\b(?:to the power of|raised to the power of|raised to|power of)\b/g,"^")
      .replace(/\bsquared\b/g,"^ 2").replace(/\bcubed\b/g,"^ 3")
      .replace(/\b(?:multiplied by|times)\b/g,"*").replace(/\b(?:divided by|over)\b/g,"/")
      .replace(/\b(?:plus|added to)\b/g,"+").replace(/\b(?:minus|negative)\b/g,"-")
      .replace(/\b(?:is equal to|equal to|equals)\b/g,"=").replace(/\b(?:modulo|modulus|remainder after dividing by)\b/g,"mod")
      .replace(/\bpercent(?:age)?\b/g,"%").replace(/\bcomma\b/g,",")
      .replace(/\b(?:previous result|last answer|previous answer|last result|answer)\b/g,"ans")
      .replace(/\b(?:degrees?|radians?)\b/g,"").trim();
    // Translate direct operator commands, without mistaking a fresh calculation for a follow-up.
    let p;
    if((p=s.match(/^(add|multiply)\s+(.+?)\s+(?:to|by|and)\s+(.+)$/)))s=p[2]+(p[1]==="add"?" + ":" * ")+p[3];
    else if((p=s.match(/^subtract\s+(.+?)\s+from\s+(.+)$/)))s=p[2]+" - "+p[1];
    else if((p=s.match(/^divide\s+(.+?)\s+by\s+(.+)$/)))s=p[1]+" / "+p[2];
    else if((p=s.match(/^(add|subtract|multiply|divide|[+*/])\s*(?:by\s+)?(.+)$/))){if(!hasAns)fail("Calculate something first before using a follow-up.");s="ans "+({add:"+",subtract:"-",multiply:"*",divide:"/"}[p[1]]||p[1])+" "+p[2];}
    else if((p=s.match(/^subtract\s+(.+)$/))){if(!hasAns)fail("Calculate something first.");s="ans - "+p[1];}
    s=s.replace(/\b(?:of|the number)\s+(?=[+-]?\d)/g," ").replace(/\b([a-z]+)\s+of\b/g,(a,b)=>functions.has(b)||["factorial","diff","differentiate","derivative","integrate","integral","factor","expand","simplify"].includes(b)?b:a);
    if(!/^(?:mean|median|std|variance|min|max|sum|prod)\b/.test(s)&&!s.includes("("))s=s.replace(/\b\d{1,3}(?:,\d{3})+\b/g,x=>x.replace(/,/g,""));
    s=wordsToNumbers(s);
    const logarithm=s.match(/^log base (\d+(?:\.\d+)?) of (\d+(?:\.\d+)?)$/);
    if(logarithm)return "log("+logarithm[2]+","+logarithm[1]+")";
    // Statistical lists: a list may use commas, "and", or pauses transcribed as spaces.
    const stat=s.match(/^(mean|median|std|variance|min|max|sum|prod)\s+(?:of\s+)?(.+)$/);
    if(stat && !stat[2].startsWith("(")){
      const list=stat[2].replace(/\band\b/g,",").replace(/,\s*,+/g,",").replace(/([+-])\s+(?=\d)/g,"$1").trim();
      const items=list.split(/\s*,\s*|\s+/).filter(Boolean);
      if(items.length&&items.every(x=>/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(x))) return stat[1]+"(["+items.join(",")+"])";
      fail("Say the dataset as numbers separated by commas or 'and'.");
    }
    const modulo=s.match(/^mod\s+(?:of\s+)?([+-]?\s*\d+(?:\.\d+)?)\s*(?:,|and)\s*([+-]?\s*\d+(?:\.\d+)?)$/);
    if(modulo)return "mod("+modulo[1].replace(/\s/g,"")+","+modulo[2].replace(/\s/g,"")+")";
    s=s.replace(/\band\b/g,",");
    // A postfix factorial, or the prefix 'factorial of 5'.
    s=s.replace(/(\d+(?:\.\d+)?)\s+factorial\b/g,"$1 !");
    const tokens=s.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[^\s]/g)||[];
    let idx=0;
    function atom(){
      const t=tokens[idx++];
      if(!t)fail("Missing value.");
      if(t==="+"||t==="-")return t+atom();
      if(t==="("||t==="["){
        const end=t==="("?")":"]"; let out=t;
        while(idx<tokens.length&&tokens[idx]!==end){out+=item();if(tokens[idx]===","){out+=",";idx++;}else if(tokens[idx]!==end)break;}
        if(tokens[idx]===end)idx++;
        return out+end;
      }
      if(functions.has(t)){
        if(tokens[idx]==="(")return t+atom();
        if(t==="factorial")return "("+atom()+")!";
        if(t==="mod")fail("Say 10 modulo 3 or type mod(10,3).");
        return t+"("+atom()+")";
      }
      if(/^\d/.test(t)||constants.has(t)||variables.has(t))return t;
      fail("Unrecognized word: "+t);
    }
    function item(){
      if(idx>=tokens.length)return "";
      let out=atom();
      while(idx<tokens.length){
        const t=tokens[idx];
        if(["!","%"].includes(t)){out+=t;idx++;continue;}
        if(["+","-","*","/","^","mod","="].includes(t)){idx++;out+=(t==="mod"?" mod ":t)+atom();continue;}
        if((constants.has(t)||variables.has(t))&&/\d$|\)$/.test(out)){out+="*"+atom();continue;}
        break;
      }
      return out;
    }
    let prefix="";
    if(tokens[0]&&/^(solve|diff|differentiate|derivative|integrate|integral|expand|factor|simplify|limit|defint)$/.test(tokens[0]))prefix=tokens[idx++]+" ";
    let parsed=item();
    if(prefix&&tokens[idx]===","){idx++;parsed+=","+item();}
    if(idx!==tokens.length)fail("Could not interpret the complete command near "+tokens[idx]+".");
    return prefix+parsed;
  }
  function localWordProblem(source,opts){
    // Strict, template-based offline support: do not infer missing data or silently ignore extra numbers.
    const s=source.toLowerCase().replace(/,/g,"");
    let p=s.match(/\bbought\s+(\d+(?:\.\d+)?)\s+[^.?!]+?\s+for\s+(\d+(?:\.\d+)?)\s+(?:cedis|dollars|pounds)\s+and\s+sold\s+each(?:\s+\w+)?\s+for\s+(\d+(?:\.\d+)?)\s+(?:cedis|dollars|pounds)\.?\s*(?:what (?:was|is) (?:the |his |her )?(?:profit|loss)|find (?:the )?profit)\??$/);
    if(p&&new Set(s.match(/\b(?:cedis|dollars|pounds)\b/g)||[]).size===1){const unit=s.includes("cedis")?"cedis":s.includes("dollars")?"dollars":"pounds", expr=p[1]+"*"+p[3]+"-"+p[2],r=numeric(expr,opts);const sale=m.multiply(bn(p[1]),bn(p[3]));return {...r,expression:expr,answer:fmt(m.abs(r.value))+" "+unit+" "+(m.smaller(r.value,0)?"loss":m.equal(r.value,0)?"(break-even)":"profit"),steps:["Quantity: "+p[1],"Total selling price: "+p[1]+" × "+p[3]+" = "+fmt(sale)+" "+unit,"Net profit = selling price − cost price = "+fmt(r.value)+" "+unit],kind:"Local word problem"};}
    p=s.match(/^(?:a |the )?rectangle (?:is|measures) (\d+(?:\.\d+)?)\s*(meters?|metres?|centimeters?|centimetres?|cm|m) (?:long|in length) and (\d+(?:\.\d+)?)\s*\2 (?:wide|in width)[.?!]?\s*(?:find|calculate|what is) (?:its |the )?(area|perimeter)\??$/);
    if(p){const expr=p[4]==="area"?p[1]+"*"+p[3]:"2*("+p[1]+"+"+p[3]+")";const r=numeric(expr,opts),unit=p[2]+(p[4]==="area"?"²":"");return {...r,answer:r.answer+" "+unit,steps:[p[4]==="area"?"Rectangle area = length × width.":"Rectangle perimeter = 2(length + width).",...r.steps.slice(0,-1),"Answer: "+r.answer+" "+unit],kind:"Local word problem"};}
    return null;
  }
  function solve(source, opts={}) {
    opts={angle:"DEG",ans:null,...opts};
    let expr=clean(source);
    if(!expr)fail("Enter a calculation.");
    // Spoken commands can contain an explicit angle unit.
    if(/\bradians?\b/i.test(expr))opts.angle="RAD";
    if(/\bdegrees?\b/i.test(expr))opts.angle="DEG";
    const word=localWordProblem(expr,opts);if(word)return word;
    if(opts.voice||/[a-z]\s+[a-z]|\b(?:of|plus|minus|times|equals|billion|trillion|million|quadrillion|quintillion)\b/i.test(expr)){
      // Preserve direct CAS commands (spaces may be syntactically significant), otherwise normalize language.
      if(!allowedCAS.test(expr)||/\b(?:plus|minus|times|equals|squared|cubed|of|with respect|power of)\b/i.test(expr))expr=speech(expr,opts.ans!=null);
    }
    expr=balance(expr);
    if(!expr)fail("Enter a calculation.");
    if(expr.includes("=")||allowedCAS.test(expr))return symbolic(expr,opts);
    return numeric(expr,opts);
  }
  root.CalculatorEngine={solve,speech,fmt,clean,balance};
})(globalThis);
