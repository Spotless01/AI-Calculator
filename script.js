/* =====================================================
   AI VOICE CALCULATOR — VERSION 9
   Basic Mode • Scientific Mode • Voice • Steps
===================================================== */

math.config({
  number: "BigNumber",
  precision: 128
});

math.import({
  sin: x => math.bignumber(Math.sin(Number(x) * Math.PI / 180)),
  cos: x => math.bignumber(Math.cos(Number(x) * Math.PI / 180)),
  tan: x => math.bignumber(Math.tan(Number(x) * Math.PI / 180)),

  // log base 10
  log: x => math.bignumber(Math.log10(Number(x))),

  // natural log
  ln: x => math.bignumber(Math.log(Number(x)))
}, { override: true });

let expression = "";
let lastResult = null;
let contextActive = false;
let recognition;
let voices = [];

const screens = document.querySelectorAll(".screen");
const introText = document.querySelector(".intro-text");
const expEl = document.getElementById("expression");
const resEl = document.getElementById("result");
const stepsBox = document.getElementById("stepsBox");
const buttons = document.querySelectorAll(".holo-keys button");
const voiceBtn = document.getElementById("voiceBtn");
const themeSelect = document.getElementById("themeSelect");
const speechToggle = document.getElementById("speechToggle");
const modeBtns = document.querySelectorAll(".mode-btn");
const basicKeys = document.getElementById("basicKeys");
const scientificKeys = document.getElementById("scientificKeys");

/* ================= SCREEN FLOW ================= */
function showScreen(name) {
  screens.forEach(s => s.classList.remove("active"));
  document.querySelector(`[data-screen="${name}"]`)?.classList.add("active");
}

showScreen("boot");

setTimeout(() => {
  showScreen("intro");
  typeIntro();
}, 1800);

function typeIntro() {
  const message = "Hello, I am your AI voice calculator. Choose Basic or Scientific mode.";
  introText.textContent = "";
  let i = 0;

  const typer = setInterval(() => {
    introText.textContent += message[i++] || "";
    if (i >= message.length) {
      clearInterval(typer);
      setTimeout(() => {
        showScreen("calc");
        setupVoice();
      }, 900);
    }
  }, 35);
}

/* ================= THEME ================= */
function applyTheme(name) {
  document.body.className = "";
  document.body.classList.add(`theme-${name}`);
  localStorage.setItem("theme", name);
}

applyTheme(localStorage.getItem("theme") || "dark");

themeSelect.onchange = e => applyTheme(e.target.value);

/* ================= VOICE OUTPUT ================= */
speechSynthesis.onvoiceschanged = () => {
  voices = speechSynthesis.getVoices();
};

function speak(text) {
  if (!speechToggle.checked) return;
  if (!speechSynthesis) return;

  speechSynthesis.cancel();

  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.voice = voices.find(v => v.lang === "en-US") || voices[0];
  u.rate = 0.95;

  speechSynthesis.speak(u);
}

/* ================= MODE SWITCH ================= */
modeBtns.forEach(btn => {
  btn.onclick = () => {
    modeBtns.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");

    const mode = btn.dataset.mode;

    if (mode === "basic") {
      basicKeys.classList.add("active");
      scientificKeys.classList.remove("active");
      speak("Basic calculator mode activated");
    } else {
      scientificKeys.classList.add("active");
      basicKeys.classList.remove("active");
      speak("Scientific calculator mode activated");
    }
  };
});

/* ================= DISPLAY ================= */
function renderMath(el, value) {
  el.innerHTML = `\\(${value}\\)`;
  if (window.MathJax) MathJax.typesetPromise();
}

function updateExpression(value) {
  expEl.textContent = value || "0";
}

/* ================= HELPERS ================= */
function autoCloseExpression(expr) {
  const openSquare = (expr.match(/\[/g) || []).length;
  const closeSquare = (expr.match(/\]/g) || []).length;

  if (openSquare > closeSquare) {
    expr += "]".repeat(openSquare - closeSquare);
  }

  const openRound = (expr.match(/\(/g) || []).length;
  const closeRound = (expr.match(/\)/g) || []).length;

  if (openRound > closeRound) {
    expr += ")".repeat(openRound - closeRound);
  }

  return expr;
}

function cleanExpression(expr) {
  return expr
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt")
    .replace(/÷/g, "/")
    .replace(/×/g, "*")
    .replace(/(\d)(x)/gi, "$1*$2")
    .replace(/(\d+)mod(\d+)/gi, "mod($1,$2)");
}

/* ================= EQUATION SOLVER ================= */
function solveLinearEquation(equation) {
  try {
    let [left, right] = equation.split("=");

    left = cleanExpression(left);
    right = cleanExpression(right);

    const f = x => math.evaluate(`(${left}) - (${right})`, { x });

    const b = math.number(f(0));
    const y1 = math.number(f(1));
    const a = y1 - b;

    if (a === 0) {
      return {
        result: "No unique solution",
        steps: [
          "Equation detected.",
          "The calculator tried to rewrite it into the form ax + b = 0.",
          "The x coefficient appears to be 0, so there is no unique solution."
        ]
      };
    }

    const x = -b / a;

    return {
      result: `x = ${x}`,
      steps: [
        `Original equation: ${equation}`,
        `Move everything to one side: (${left}) - (${right}) = 0`,
        `Identify the linear form: ax + b = 0`,
        `Calculated a = ${a}`,
        `Calculated b = ${b}`,
        `Use x = -b / a`,
        `x = ${x}`
      ]
    };

  } catch {
    return {
      result: "Cannot solve",
      steps: [
        "The equation could not be solved.",
        "This version supports simple linear equations such as 2x + 5 = 15."
      ]
    };
  }
}

/* ================= STEP GENERATION ================= */
function generateSteps(expr, result) {
  const steps = [];

  steps.push(`Expression entered: ${expr}`);

  if (expr.includes("=")) {
    return solveLinearEquation(expr).steps;
  }

  if (/sin|cos|tan/.test(expr)) {
    steps.push("Trigonometric function detected.");
    steps.push("This calculator uses degrees, not radians.");
  }

  if (/sqrt/.test(expr)) {
    steps.push("Square root function detected.");
    steps.push("The calculator finds the number which, when multiplied by itself, gives the value inside the root.");
  }

  if (/log/.test(expr)) {
    steps.push("Logarithm detected.");
    steps.push("log(x) calculates the base-10 logarithm.");
  }

  if (/ln/.test(expr)) {
    steps.push("Natural logarithm detected.");
    steps.push("ln(x) calculates the logarithm using base e.");
  }

  if (/mean|median|std|variance|min|max/.test(expr)) {
    steps.push("Statistical calculation detected.");
    steps.push("The calculator evaluates the dataset using the selected statistical function.");
  }

  if (/[\^]/.test(expr)) {
    steps.push("Power operation detected.");
    steps.push("The base is raised to the given exponent.");
  }

  if (/[*/]/.test(expr)) {
    steps.push("Multiplication or division is solved before addition or subtraction.");
  }

  if (/[+\-]/.test(expr)) {
    steps.push("Addition and subtraction are solved after higher-priority operations.");
  }

  steps.push(`Final answer: ${result}`);

  return steps;
}

function showSteps(steps) {
  stepsBox.innerHTML = `
    <ol>
      ${steps.map(step => `<li>${step}</li>`).join("")}
    </ol>
  `;
}


function isSymbolicProblem(expr) {
  return (
    expr.includes("=") ||
    expr.startsWith("solve") ||
    expr.startsWith("expand") ||
    expr.startsWith("factor") ||
    expr.startsWith("simplify") ||
    expr.startsWith("diff") ||
    expr.startsWith("differentiate") ||
    expr.startsWith("integrate")
  );
}

function runCAS(expr) {
  try {
    let clean = expr.replace(/^solve/, "");

    if (clean.includes("=")) {
      const solution = nerdamer.solveEquations(clean, "x").toString();

      return {
        result: solution,
        steps: [
          `Equation detected: ${clean}`,
          "The equation was sent to the symbolic algebra engine.",
          "The solver isolated x where possible.",
          `Solution: ${solution}`
        ]
      };
    }

    if (expr.startsWith("expand")) {
      const inside = expr.replace("expand", "");
      const result = nerdamer(`expand(${inside})`).toString();

      return {
        result,
        steps: [
          `Expression detected: ${inside}`,
          "Expanded brackets and powers using symbolic algebra.",
          `Result: ${result}`
        ]
      };
    }

    if (expr.startsWith("factor")) {
      const inside = expr.replace("factor", "");
      const result = nerdamer(`factor(${inside})`).toString();

      return {
        result,
        steps: [
          `Expression detected: ${inside}`,
          "Factored the expression symbolically.",
          `Result: ${result}`
        ]
      };
    }

    if (expr.startsWith("simplify")) {
      const inside = expr.replace("simplify", "");
      const result = nerdamer(inside).toString();

      return {
        result,
        steps: [
          `Expression detected: ${inside}`,
          "Simplified the expression symbolically.",
          `Result: ${result}`
        ]
      };
    }

    if (expr.startsWith("diff") || expr.startsWith("differentiate")) {
      const inside = expr.replace("differentiate", "").replace("diff", "");
      const result = nerdamer(`diff(${inside},x)`).toString();

      return {
        result,
        steps: [
          `Function detected: ${inside}`,
          "Applied symbolic differentiation with respect to x.",
          `Derivative: ${result}`
        ]
      };
    }

    if (expr.startsWith("integrate")) {
      const inside = expr.replace("integrate", "");
      const result = nerdamer(`integrate(${inside},x)`).toString();

      return {
        result,
        steps: [
          `Function detected: ${inside}`,
          "Applied symbolic integration with respect to x.",
          `Integral: ${result} + C`
        ]
      };
    }

    const result = nerdamer(expr).toString();

    return {
      result,
      steps: [
        `Symbolic expression detected: ${expr}`,
        "The expression was simplified using the CAS engine.",
        `Result: ${result}`
      ]
    };

  } catch {
    return null;
  }
}


/* ================= EVALUATION ================= */
function evaluateExpression(expr) {
  try {
    if (!expr.trim()) return;

    expr = cleanExpression(expr);
    expr = autoCloseExpression(expr);

    if (isSymbolicProblem(expr) && typeof nerdamer !== "undefined") {
      const cas = runCAS(expr);

      if (cas) {
        resEl.textContent = cas.result;
        showSteps(cas.steps);
        speak(`The answer is ${cas.result}`);
        return;
      }
    }

    const result = math.evaluate(expr);
    const resultText = result.toString();

    lastResult = result;
    contextActive = true;
    expression = resultText;

    renderMath(resEl, resultText);
    showSteps(generateSteps(expr, resultText));

    speak(`That equals ${resultText}`);

  } catch {
    resEl.textContent = "Error";
    showSteps([
      "The calculator could not solve this.",
      "Try examples like sin(30), tan(45), mean([1,2,3]), 2 billion plus 3 trillion, solve 2x+5=15, diff x^3, or integrate x^2."
    ]);
    speak("Calculation error");
  }
}

/* ================= VOICE PARSING ================= */
function normalizeVoice(text) {
  return text
    .toLowerCase()

    // huge numbers
    .replace(/(\d+)\s*million/g, "($1*1000000)")
    .replace(/(\d+)\s*billion/g, "($1*1000000000)")
    .replace(/(\d+)\s*trillion/g, "($1*1000000000000)")
    .replace(/(\d+)\s*quadrillion/g, "($1*1000000000000000)")

    // commands
    .replace(/what is|calculate|find|evaluate|compute/g, "")

    // operators
    .replace(/plus/g, "+")
    .replace(/minus/g, "-")
    .replace(/times|multiplied by/g, "*")
    .replace(/divided by|over/g, "/")
    .replace(/modulo|modulus|mod/g, "mod")

    // equals
    .replace(/equals|equal to|is equal to/g, "=")

    // powers
    .replace(/to the power of/g, "^")
    .replace(/squared/g, "^2")
    .replace(/cubed/g, "^3")

    // scientific
    .replace(/square root of/g, "sqrt(")
    .replace(/sine of/g, "sin(")
    .replace(/sin of/g, "sin(")
    .replace(/cosine of/g, "cos(")
    .replace(/cos of/g, "cos(")
    .replace(/tangent of/g, "tan(")
    .replace(/tan of/g, "tan(")
    .replace(/log of/g, "log(")
    .replace(/natural log of/g, "ln(")
    .replace(/\bln of/g, "ln(")

    // constants
    .replace(/pi/g, "pi")
    .replace(/euler'?s? number/g, "e")

    // statistics
    .replace(/mean of/g, "mean([")
    .replace(/average of/g, "mean([")
    .replace(/median of/g, "median([")
    .replace(/standard deviation of/g, "std([")
    .replace(/variance of/g, "variance([")
    .replace(/minimum of/g, "min([")
    .replace(/maximum of/g, "max([")
    .replace(/\band\b/g, ",")

    .replace(/\s+/g, "")
    .replace(/[^0-9a-z+\-*/.^()=,\[\]!]/g, "");
}

function detectFollowUp(text) {
  if (/add|plus/.test(text)) return "add";
  if (/subtract|minus/.test(text)) return "subtract";
  if (/multiply|times/.test(text)) return "multiply";
  if (/divide|over/.test(text)) return "divide";
  return null;
}

function extractNumber(text) {
  const match = text.match(/-?\d+(\.\d+)?/);
  return match ? math.bignumber(match[0]) : null;
}

function handleFollowUp(text) {
  if (!contextActive || lastResult === null || typeof lastResult === "string") {
    speak("Please start with a calculation first");
    return;
  }

  const op = detectFollowUp(text);
  const n = extractNumber(text);

  if (!op || !n) return;

  if (op === "add") lastResult = math.add(lastResult, n);
  if (op === "subtract") lastResult = math.subtract(lastResult, n);
  if (op === "multiply") lastResult = math.multiply(lastResult, n);
  if (op === "divide") lastResult = math.divide(lastResult, n);

  expression = lastResult.toString();
  renderMath(resEl, expression);
  showSteps([`Previous result used.`, `${op} ${n}`, `Final answer: ${expression}`]);
  speak(`That equals ${expression}`);
}

/* ================= VOICE INPUT ================= */
function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SR) {
    voiceBtn.disabled = true;
    voiceBtn.textContent = "No Voice";
    return;
  }

  recognition = new SR();
  recognition.lang = "en-US";

  recognition.onresult = e => {
    const spoken = e.results[0][0].transcript.toLowerCase();

    if (
  spoken.includes("word problem") ||
  spoken.includes("explain") ||
  spoken.includes("solve this") ||
  spoken.length > 40
) {
  solveWithAI(spoken);
  return;
}

    if (spoken.includes("basic mode")) {
      document.querySelector('[data-mode="basic"]').click();
      return;
    }

    if (spoken.includes("scientific mode")) {
      document.querySelector('[data-mode="scientific"]').click();
      return;
    }

    if (spoken.includes("clear")) {
      clearCalculator();
      return;
    }

    if (contextActive && detectFollowUp(spoken)) {
      handleFollowUp(spoken);
      return;
    }

    const parsed = normalizeVoice(spoken);

    if (parsed) {
      expression = parsed;
      updateExpression(expression);
      evaluateExpression(expression);
    }
  };

  voiceBtn.onclick = () => recognition.start();
}

async function solveWithAI(problem) {
  try {
    resEl.textContent = "Thinking...";
    stepsBox.innerHTML = "<p>AI is analyzing the problem...</p>";

    const response = await fetch("http://localhost:5000/solve-word-problem", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ problem })
    });

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error);
    }

    expression = data.expression || problem;
    expEl.textContent = expression;
    resEl.textContent = data.answer;

    showSteps(data.steps || ["No steps returned."]);
    speak(data.spokenAnswer || `The answer is ${data.answer}`);

  } catch (error) {
    resEl.textContent = "AI Error";
    showSteps([
      "The AI backend could not solve this problem.",
      "Make sure your backend server is running.",
      "Check your API key and internet connection."
    ]);
    speak("AI solving failed");
  }
}

/* ================= BUTTON INPUT ================= */
buttons.forEach(btn => {
  btn.onclick = () => {
    const v = btn.textContent;

    if (v === "AC") {
      clearCalculator();
      return;
    }

    if (v === "=") {
      evaluateExpression(expression);
      return;
    }

    if (v === "π") expression += "pi";
    else if (v === "√") expression += "sqrt(";
    else if (["sin", "cos", "tan", "log", "ln", "abs", "mod"].includes(v)) expression += `${v}(`;
    else if (["mean", "median", "std", "variance", "min", "max"].includes(v)) {
  expression += `${v}([`;
}
    else expression += v;

    updateExpression(expression);
  };
});

function clearCalculator() {
  expression = "";
  lastResult = null;
  contextActive = false;

  expEl.textContent = "0";
  resEl.textContent = "—";
  stepsBox.innerHTML = "<p>Steps will appear here after calculation.</p>";

  speak("Calculator cleared");
}