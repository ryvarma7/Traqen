/** Pure RFC 4180 CSV helpers shared by the export route and CSV import.
 *  No I/O, no framework imports — testable with the node test runner. */

const FORMULA_PREFIX = /^[\s]*[=+\-@]/;

/** Guard against spreadsheet formula injection: a text cell that starts with
 *  =, +, -, or @ (optionally after whitespace) gets a leading apostrophe so
 *  Excel/Sheets treat it as plain text. */
function guardFormula(value: string): string {
  return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

function serializeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = guardFormula(String(value));
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export type CsvRow = Record<string, unknown> | unknown[];

/** Serialize rows to RFC 4180 CSV with CRLF line endings. Rows may be arrays
 *  (positional, matched to `headers`) or objects (values looked up by header
 *  name). Text cells are formula-guarded and quoted only when needed. */
export function serializeCsv(headers: string[], rows: CsvRow[]): string {
  const lines: string[] = [headers.map((h) => serializeCell(h)).join(",")];
  for (const row of rows) {
    const cells = Array.isArray(row)
      ? headers.map((_, i) => serializeCell(row[i]))
      : headers.map((h) => serializeCell(row[h]));
    lines.push(cells.join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/** Parse RFC 4180 CSV: quoted fields, doubled quotes inside quotes, embedded
 *  newlines inside quotes, CRLF/LF/CR line endings, optional UTF-8 BOM.
 *  Returns rows of raw string cells; blank trailing lines are dropped. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;

  const endField = () => {
    row.push(field);
    field = "";
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    // Skip fully empty trailing/blank lines (a single empty cell).
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
    } else if (char === ",") {
      endField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      field += char;
      fieldStarted = true;
    }
  }

  // Flush the last row when the input did not end with a newline.
  if (fieldStarted || field.length > 0 || row.length > 0) endRow();
  return rows;
}

/** Curried helper: `csvToObjects(headers)(rows)` maps positional rows to
 *  records keyed by the given headers. Missing cells become "". */
export function csvToObjects(
  headers: string[]
): (rows: string[][]) => Record<string, string>[] {
  return (rows) =>
    rows.map((row) => {
      const record: Record<string, string> = {};
      headers.forEach((header, i) => {
        record[header] = row[i] ?? "";
      });
      return record;
    });
}
