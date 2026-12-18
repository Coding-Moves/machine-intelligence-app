export function escapeTex(value: string) {
  const replacements: Record<string, string> = {
    "\\": "\\textbackslash{}",
    "&": "\\&",
    "%": "\\%",
    $: "\\$",
    "#": "\\#",
    _: "\\_",
    "{": "\\{",
    "}": "\\}",
    "~": "\\textasciitilde{}",
    "^": "\\textasciicircum{}",
  };
  const unicodeMathReplacements: Record<string, string> = {
    α: "\\ensuremath{\\alpha}",
    β: "\\ensuremath{\\beta}",
    γ: "\\ensuremath{\\gamma}",
    δ: "\\ensuremath{\\delta}",
    ε: "\\ensuremath{\\varepsilon}",
    ϵ: "\\ensuremath{\\epsilon}",
    ζ: "\\ensuremath{\\zeta}",
    η: "\\ensuremath{\\eta}",
    θ: "\\ensuremath{\\theta}",
    ϑ: "\\ensuremath{\\vartheta}",
    ι: "\\ensuremath{\\iota}",
    κ: "\\ensuremath{\\kappa}",
    λ: "\\ensuremath{\\lambda}",
    μ: "\\ensuremath{\\mu}",
    µ: "\\ensuremath{\\mu}",
    ν: "\\ensuremath{\\nu}",
    ξ: "\\ensuremath{\\xi}",
    ο: "o",
    π: "\\ensuremath{\\pi}",
    ϖ: "\\ensuremath{\\varpi}",
    ρ: "\\ensuremath{\\rho}",
    ϱ: "\\ensuremath{\\varrho}",
    σ: "\\ensuremath{\\sigma}",
    ς: "\\ensuremath{\\varsigma}",
    τ: "\\ensuremath{\\tau}",
    υ: "\\ensuremath{\\upsilon}",
    φ: "\\ensuremath{\\phi}",
    ϕ: "\\ensuremath{\\varphi}",
    χ: "\\ensuremath{\\chi}",
    ψ: "\\ensuremath{\\psi}",
    ω: "\\ensuremath{\\omega}",
    Α: "A",
    Β: "B",
    Γ: "\\ensuremath{\\Gamma}",
    Δ: "\\ensuremath{\\Delta}",
    Ε: "E",
    Ζ: "Z",
    Η: "H",
    Θ: "\\ensuremath{\\Theta}",
    Ι: "I",
    Κ: "K",
    Λ: "\\ensuremath{\\Lambda}",
    Μ: "M",
    Ν: "N",
    Ξ: "\\ensuremath{\\Xi}",
    Ο: "O",
    Π: "\\ensuremath{\\Pi}",
    Ρ: "P",
    Σ: "\\ensuremath{\\Sigma}",
    Τ: "T",
    Υ: "\\ensuremath{\\Upsilon}",
    Φ: "\\ensuremath{\\Phi}",
    Χ: "X",
    Ψ: "\\ensuremath{\\Psi}",
    Ω: "\\ensuremath{\\Omega}",
    "≤": "\\ensuremath{\\le}",
    "≥": "\\ensuremath{\\ge}",
    "≈": "\\ensuremath{\\approx}",
    "≠": "\\ensuremath{\\ne}",
    "×": "\\ensuremath{\\times}",
    "÷": "\\ensuremath{\\div}",
    "±": "\\ensuremath{\\pm}",
    "∓": "\\ensuremath{\\mp}",
    "∞": "\\ensuremath{\\infty}",
    "∑": "\\ensuremath{\\sum}",
    "∏": "\\ensuremath{\\prod}",
    "∂": "\\ensuremath{\\partial}",
    "∇": "\\ensuremath{\\nabla}",
    "∈": "\\ensuremath{\\in}",
    "∉": "\\ensuremath{\\notin}",
    "∝": "\\ensuremath{\\propto}",
    "→": "\\ensuremath{\\rightarrow}",
    "←": "\\ensuremath{\\leftarrow}",
    "↔": "\\ensuremath{\\leftrightarrow}",
    "⇒": "\\ensuremath{\\Rightarrow}",
    "⇐": "\\ensuremath{\\Leftarrow}",
    "⇔": "\\ensuremath{\\Leftrightarrow}",
    "°": "\\textdegree{}",
  };
  const normalized = value
    .replace(/[\u00a0]/g, " ")
    .replace(/[—–]/g, "---")
    .replace(/[\u2010-\u2012\u2015]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...");
  const escaped = normalized
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[\\&%$#_{}~^]/g, (character) => replacements[character]);
  const mathEscaped = escaped.replace(
    /[αβγδεϵζηθϑικλμµνξοπϖρϱσςτυφϕχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ≤≥≈≠×÷±∓∞∑∏∂∇∈∉∝→←↔⇒⇐⇔°]/g,
    (character) => unicodeMathReplacements[character],
  );
  // Translate the supported Arabic-script letters into ArabTeX input.
  const arabtexLetters: Record<string, string> = {
    ا: "A",
    ب: "b",
    پ: "p",
    ت: "t",
    د: "d",
    ر: "r",
    ز: "z",
    س: "s",
    ش: "^s",
    ف: "f",
    ق: "q",
    ک: "k",
    ك: "k",
    گ: "g",
    ل: "l",
    م: "m",
    ن: "n",
    و: "w",
    ی: "y",
    ي: "y",
    ہ: "h",
    ه: "h",
  };
  return mathEscaped.replace(/[\u0600-\u06ff]+/gu, (script) => {
    const letters = [...script].map((letter) => arabtexLetters[letter]);
    return letters.every((letter) => letter !== undefined)
      ? `\\RL{${letters.join("")}}`
      : script;
  });
}
