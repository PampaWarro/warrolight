const ACRONYMS: { [word: string]: string } = { hsv: "HSV", led: "LED" };

// "Joya_BM23_art" -> "Joya BM23 art", "aliveDots" -> "Alive dots".
export const effectName = (program: string) => {
  const words = program
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) =>
      ACRONYMS[word.toLowerCase()] ??
      (word === word.toUpperCase() ? word : word.toLowerCase())
    );
  const name = words.join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
};
