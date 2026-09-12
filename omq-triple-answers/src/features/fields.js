// ROLE: Define the shared answer fields and exact-match semantics.
export const fields = {
  ARTIST: { label: 'Artist', answerKey: 'artist', scoreKey: 'artist' },
  TITLE: { label: 'Title', answerKey: 'title', scoreKey: 'title' },
  CREATOR: { label: 'Mapper', answerKey: 'creator', scoreKey: 'mapper' }
};

export const fieldKinds = Object.keys(fields);

export function exactMatch(value, answer) {
  return String(value).toLocaleLowerCase() === String(answer).toLocaleLowerCase();
}
