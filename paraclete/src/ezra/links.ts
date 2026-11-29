// Ezra page URLs, built on EZRA_URL (e.g. https://renaiparagonic.live/ezra).
// They follow the routes in Controllers/Ezra/NotesController.cs.
export const noteLink = (base: string, id: number, slug: string) => `${base}/notes/${id}/${slug}`;
export const strongsLink = (base: string, id: string) => `${base}/strongs/${id}`;
export const tagLink = (base: string, name: string) => `${base}/tags/${encodeURIComponent(name)}`;
export const searchLink = (base: string, q: string) => `${base}/search?q=${encodeURIComponent(q)}`;
