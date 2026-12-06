/**
 * Joins pieces of a Traditional Chinese sentence around a name that came from
 * outside, such as an agent's display name. A space separates a Han
 * character from a Latin letter or digit (交給 Sixth reviewer), and no space
 * separates two Han characters (交給審閱 Agent), so a name never brings in a
 * gap the sentence did not have (UXR-047). English text is not passed here.
 */
const latin = /[\p{Script=Latin}\p{Nd}]/u;
const han = /\p{Script=Han}/u;

function needsSpace(before: string, after: string): boolean {
  return (han.test(before) && latin.test(after)) || (latin.test(before) && han.test(after));
}

export function joinZh(...parts: readonly string[]): string {
  return parts.reduce((joined, part) => {
    const left = joined.trimEnd();
    const right = part.trimStart();
    if (left === "") return right;
    if (right === "") return left;
    return needsSpace(left.slice(-1), right.slice(0, 1)) ? `${left} ${right}` : `${left}${right}`;
  }, "");
}
