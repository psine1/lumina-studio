/** A comment pinned to a point of the generated image. Positions go from 0 to 1 from the top-left corner. */
export type ImageNote = { id: string; x: number; y: number; text: string };

export const MAX_IMAGE_NOTES = 4;
export const MAX_NOTE_LENGTH = 100;
/** The adjustment request accepts 700 characters in total. */
const MAX_INSTRUCTION = 700;

function area(x: number, y: number) {
  const row = y < 1 / 3 ? "upper" : y < 2 / 3 ? "middle" : "lower", column = x < 1 / 3 ? "left" : x < 2 / 3 ? "center" : "right";
  return row === "middle" && column === "center" ? "center" : `${row} ${column}`;
}

/** Turns the pinned comments into one adjustment request the image model can follow. Empty comments are skipped. */
export function imageNotesInstruction(notes: ImageNote[]) {
  const written = notes.filter(note => note.text.trim()).slice(0, MAX_IMAGE_NOTES);
  if (!written.length) return "";
  const lines = written.map((note, index) => `${index + 1}. [x ${Math.round(note.x * 100)}%, y ${Math.round(note.y * 100)}%, ${area(note.x, note.y)}] ${note.text.trim().replace(/\s+/g, " ").slice(0, MAX_NOTE_LENGTH)}`);
  return ["Change only what each note asks, at its point of the current image (x from the left, y from the top). Keep everything else identical.", ...lines].join("\n").slice(0, MAX_INSTRUCTION);
}
