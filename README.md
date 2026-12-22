# VoiceCalc — AI Scientific Calculator (Version 10)

A rebuilt local-first version of the original AI Scientific Calculator, with a responsive interface, basic and scientific modes, a real calculation-steps panel, voice interaction, history and an optional AI word-problem tutor.

## Run locally

Extract the complete project. Keep the **vendor/** directory beside index.html. All three math libraries are bundled, so local calculations do not require CDN downloads, a backend, or an OpenAI API key.

Open the extracted folder in VS Code and use Live Server on index.html. Alternatively, if Python is installed:

```powershell
python -m http.server 5500
```

Open http://localhost:5500. Use Chrome or Edge for speech recognition and allow microphone access. Some browsers do not implement Web Speech recognition, and speech recognition may require an internet connection. Voice output can be toggled or triggered with Read answer / Read steps. Type or use the keypad if speech is unavailable.

### Basic mode / Scientific mode

Both modes retain the numerical keypad. Scientific mode adds functions, constants, brackets, an equation equality key, and editable templates for algebra, differentiation, integration, determinants and factoring. The prominent = button evaluates; the = eq key inserts an equation's equality sign. Enter evaluates an expression; Shift+Enter adds a line; Escape clears. Select DEG or RAD for numeric trigonometry. After receiving a numeric answer, an operator starts with that answer; type a new number to start over. Ans also references the last numeric result.

| Enter or say | Expected answer |
| --- | --- |
| (25+15)*4 | 160 |
| sine of thirty | 0.5 |
| tangent of forty five | 1 |
| cosine of sixty | 0.5 |
| square root of 144 | 12 |
| log of 1000 | 3 |
| natural log of e | 1 |
| log base two of eight | 3 |
| mod of ten and three | 1 |
| five factorial | 120 |
| mean of ten and twenty and thirty | 20 |
| median of 4 and 8 and 12 | 8 |
| standard deviation of 2 and 4 and 6 | 2 |
| variance of 2 and 4 and 6 | 4 |
| min of 12 and 4 and 20 | 4 |
| max of 12 and 4 and 20 | 20 |
| two billion plus three trillion | 3002000000000 |
| then say add five | 3002000000005 |
| solve x squared minus 5x plus 6 equals zero | x = 2 or x = 3 |
| diff(x^3,x) | 3*x^2 |
| integrate(x^2,x) | (1/3)*x^3 + C |
| defint(x^2,0,3,x) | 9 |
| limit(sin(x)/x,x,0) | 1 |
| det([[1,2],[3,4]]) | -2 |
| sqrt(-1) | i |
| A trader bought 20 bags of rice for 5000 cedis and sold each bag for 300 cedis. What was the profit? | 1000 cedis profit |

Voice examples: "clear calculator", "scientific mode", "basic mode", "use radians", "read answer", "read steps". Use “and” or “comma” to separate data points. To disambiguate statement scope, type parentheses or say "open parenthesis" / "close parenthesis". Numeric trig defaults to degrees, but symbolic calculus and CAS equations use radians. The equation solver supports single-variable equations; it may not enumerate all roots of transcendental/periodic equations. The CAS panel shows method and verifications where possible rather than inventing missing algebraic derivations.

Math.js uses 128-digit BigNumber precision for real arithmetic. Noninteger results normally display 16 significant digits; complex arithmetic uses Math.js complex numbers with ordinary floating-point precision. Large output may be rounded. Sample standard deviation and variance divide by n−1. Percentage uses Math.js calculator conventions (e.g. 200+10% = 220). Domain errors return a message rather than a misleading finite answer.

No calculator or AI can guarantee a solution to every possible university problem. Common structured language and a small set of explicit word-problem templates work locally. General natural-language questions may need the optional tutor. AI output is clearly marked and is not mathematically guaranteed.

## Optional AI tutor (existing Node backend)

The local math engine is intentionally independent of the backend. The backend is only needed for general word problems and online tutor explanations.

1. Open a terminal in **AI Scientific Calculator-backend**.
2. Run `npm ci` (or `npm install`).
3. Copy `.env.example` to `.env` and set your own API key. Never commit your real key.
4. Run `npm start`.
5. Visit http://localhost:5000/health to confirm the backend is running.
6. In the calculator, expand **AI word-problem tutor**. The local endpoint is http://localhost:5000/solve-word-problem. Paste a problem into the expression input and press Ask AI about current input, or enable automatic AI fallback if desired.

API billing is separate from ChatGPT Plus. If the key has insufficient quota, the tutor reports it; local calculations keep working. No actual OpenAI API request was made in the supplied test environment.

### GitHub Pages

Copy the extracted project files into your existing repository root, maintaining your existing .git directory. Do not copy a real .env or node_modules to Git. GitHub Pages hosts the static frontend (including vendor/). In your GitHub repo, select Settings → Pages, deploy from main/root. All local calculations function without a backend.

For the optional tutor, deploy the Node backend separately, e.g. on Render. Set its environment variables on the provider, configure ALLOWED_ORIGINS as your exact frontend origin (e.g. https://USERNAME.github.io, not the repository path), then paste the deployed HTTPS /solve-word-problem URL in the calculator's tutor settings. A public AI endpoint can incur costs: this backend includes origin restrictions and conservative in-memory request limiting, but before public production use add real user authentication, durable per-user quotas and provider budget controls. CORS alone does not prevent non-browser abuse. Never put API credentials in frontend files.

## Project files

- index.html — interface and controls
- style.css — dark/light responsive design
- script.js — UI state, keyboard, voice input/output, history, and optional AI request flow
- engine.js — validated Math.js computations, steps, speech parser, local word-problem patterns, Nerdamer CAS
- mathjax-config.js and vendor/ — locally bundled Math.js 11.12.0, Nerdamer 1.1.13, MathJax 3.2.2, and licenses
- AI Scientific Calculator-backend/ — optional Express AI backend (no secrets or installed dependencies)
- tests/ — reproducible engine and browser simulation tests

## Testing

From the repository root:

```powershell
node tests/engine.test.cjs
```

The test suite exercises arithmetic precedence and large numbers; all original scientific/statistics functions; inverse trig; matrices; complex roots; equation solving; differentiation, integration and limits; voice transcript parsing; and rejection of invalid input.

The optional browser simulation test uses Playwright. Install Playwright in a test environment, start the frontend on port 8765, and run `node tests/ui.test.cjs`. Set CALCULATOR_URL if using a different port, PLAYWRIGHT_MODULE if Playwright is installed elsewhere, and BROWSER_EXECUTABLE for a preinstalled Chromium. It tests buttons, editable input, theme, history/steps, MathJax rendering, and simulated recognition and speech output. Actual microphone accuracy and voice availability depend on the user's browser/device and have to be checked on the target device.

The original ZIP included a backend .env; this clean copy intentionally excludes it and .git/node_modules. If the old API key has been shared or committed publicly, revoke it and create a new one before deploying.
