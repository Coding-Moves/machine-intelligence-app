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
  const escaped = normalized.replace(
    /[\\&%$#_{}~^]/g,
    (character) => replacements[character],
  );
  const mapped = escaped.replace(
    /[αβγδεϵζηθϑικλμµνξοπϖρϱσςτυφϕχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ≤≥≈≠×÷±∓∞∑∏∂∇∈∉∝→←↔⇒⇐⇔°]/g,
    (character) => unicodeMathReplacements[character],
  );
  const removed = new Set<string>();
  const supported = /^[\x09\x0a\x0d\x20-\x7e\u00a0-\u017f\u2020-\u2022\u2030\u20ac\u2122]$/u;
  const tex = Array.from(mapped, (character) => {
    if (supported.test(character)) return character;
    const latinForm = character.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/^[A-Za-z\u00c0-\u017f]$/u.test(latinForm)) return latinForm;
    removed.add(character);
    return "";
  }).join("").replace(/ {2,}/g, " ");
  return { tex, removedCharacters: [...removed] };
}
