export interface ParsedStudentRow {
  rowNumber: number;
  fullName: string;
  email: string;
  rollNumber: string;
  department: string;
  year: string;
}

export interface CsvParseResult {
  validRows: ParsedStudentRow[];
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseStudentRosterCsv(csvText: string): CsvParseResult {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return { validRows: [], errors: ['CSV input is empty.'] };
  }

  const headerCells = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''));
  const hasHeader =
    headerCells.includes('email') ||
    headerCells.includes('fullname') ||
    headerCells.includes('name');

  const colIndex = {
    fullName: hasHeader ? headerCells.findIndex((h) => h === 'fullname' || h === 'name') : 0,
    email: hasHeader ? headerCells.findIndex((h) => h === 'email') : 1,
    rollNumber: hasHeader
      ? headerCells.findIndex((h) => h === 'rollnumber' || h === 'roll' || h === 'studentid')
      : 2,
    department: hasHeader ? headerCells.findIndex((h) => h === 'department' || h === 'dept') : 3,
    year: hasHeader ? headerCells.findIndex((h) => h === 'year' || h === 'semester') : 4,
  };

  if (colIndex.email === -1 || colIndex.fullName === -1) {
    return {
      validRows: [],
      errors: ['CSV header must include fullName and email columns (optional: rollNumber, department, year).'],
    };
  }

  const validRows: ParsedStudentRow[] = [];
  const errors: string[] = [];
  const seenEmails = new Set<string>();
  const startIdx = hasHeader ? 1 : 0;

  for (let i = startIdx; i < rawLines.length; i += 1) {
    const rowNum = i + 1;
    const cells = splitCsvLine(rawLines[i]);
    const fullName = (cells[colIndex.fullName] || '').slice(0, 120).trim();
    const email = (cells[colIndex.email] || '').toLowerCase().slice(0, 160).trim();
    const rollNumber = colIndex.rollNumber >= 0 ? (cells[colIndex.rollNumber] || '').slice(0, 40).trim() : '';
    const department = colIndex.department >= 0 ? (cells[colIndex.department] || '').slice(0, 80).trim() : '';
    const year = colIndex.year >= 0 ? (cells[colIndex.year] || '').slice(0, 20).trim() : '';

    if (fullName.length < 2) {
      errors.push(`Row ${rowNum}: Full name must be at least 2 characters.`);
      continue;
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.push(`Row ${rowNum}: Invalid email "${email}".`);
      continue;
    }
    if (seenEmails.has(email)) {
      errors.push(`Row ${rowNum}: Duplicate email "${email}" skipped.`);
      continue;
    }
    seenEmails.add(email);
    validRows.push({ rowNumber: rowNum, fullName, email, rollNumber, department, year });
  }

  return { validRows, errors };
}

export async function rosterInviteDocId(institutionId: string, email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const data = new TextEncoder().encode(`${institutionId}:${normalized}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
  return `${institutionId}_${hashHex}`;
}
