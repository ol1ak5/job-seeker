/**
 * Job boards and the model both write em dashes. The site uses the shorter en
 * dash with a space on each side, so text from outside is brought into line
 * where it is loaded; what is stored stays as it came.
 */
export function enDash(text: string): string {
  return text
    .replace(/(\d)\u2014(?=\d)/g, "$1\u2013") // a range: 2020–2024
    .replace(/(\S)[^\S\n]*\u2014[^\S\n]*(?=\S)/g, "$1 \u2013 ")
    .replace(/\u2014/g, "\u2013");
}
