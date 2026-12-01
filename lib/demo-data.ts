export type MediaKind = "pelicula" | "serie" | "anime";

export interface Title {
  id: string;
  name: string;
  year: number;
  kind: MediaKind;
  genre: string;
  duration: string;
  initials: string;
  synopsis: string;
  rating: number;
  favorite: boolean;
  watchlist: boolean;
  watching: boolean;
  seasonRatings: number[];
}

export const KIND_LABELS: Record<MediaKind, string> = {
  pelicula: "Película", serie: "Serie", anime: "Anime",
};

export const CATALOG: Title[] = [
  { id: "interstellar", name: "Interstellar", year: 2014, kind: "pelicula", genre: "Ciencia ficción", duration: "169 min", initials: "IN", synopsis: "Un grupo de exploradores atraviesa un agujero de gusano para buscar un nuevo hogar para la humanidad.", rating: 5, favorite: true, watchlist: false, watching: false, seasonRatings: [] },
  { id: "arrival", name: "La llegada", year: 2016, kind: "pelicula", genre: "Ciencia ficción", duration: "116 min", initials: "LL", synopsis: "Una lingüista intenta descifrar el lenguaje de unos visitantes y descubre una forma distinta de entender el tiempo.", rating: 4.5, favorite: true, watchlist: false, watching: false, seasonRatings: [] },
  { id: "frieren", name: "Frieren", year: 2023, kind: "anime", genre: "Fantasía", duration: "24 min / episodio", initials: "FR", synopsis: "Después de una gran aventura, una maga emprende un nuevo viaje para comprender los pequeños momentos que compartió con sus amigos.", rating: 4.5, favorite: true, watchlist: false, watching: true, seasonRatings: [4.5, 0] },
  { id: "severance", name: "Severance", year: 2022, kind: "serie", genre: "Misterio", duration: "50 min / episodio", initials: "SE", synopsis: "Un equipo de oficina descubre las consecuencias de separar los recuerdos del trabajo de los de su vida personal.", rating: 4.5, favorite: false, watchlist: false, watching: true, seasonRatings: [4.5, 0] },
  { id: "past-lives", name: "Vidas pasadas", year: 2023, kind: "pelicula", genre: "Drama", duration: "106 min", initials: "VP", synopsis: "Dos amigos de la infancia vuelven a encontrarse y se preguntan por las decisiones que los llevaron a vivir tan lejos.", rating: 4, favorite: false, watchlist: false, watching: false, seasonRatings: [] },
  { id: "bebop", name: "Cowboy Bebop", year: 1998, kind: "anime", genre: "Ciencia ficción", duration: "24 min / episodio", initials: "CB", synopsis: "Una tripulación de cazarrecompensas recorre el sistema solar mientras cada uno intenta dejar atrás su pasado.", rating: 5, favorite: true, watchlist: false, watching: false, seasonRatings: [5] },
  { id: "dune", name: "Dune: Parte dos", year: 2024, kind: "pelicula", genre: "Ciencia ficción", duration: "166 min", initials: "DU", synopsis: "Paul se une al pueblo del desierto y debe elegir entre su destino y las personas que quiere.", rating: 0, favorite: false, watchlist: true, watching: false, seasonRatings: [] },
  { id: "the-bear", name: "The Bear", year: 2022, kind: "serie", genre: "Drama", duration: "30 min / episodio", initials: "TB", synopsis: "Un chef vuelve a Chicago para hacerse cargo de un restaurante familiar y encuentra un equipo que también necesita empezar de nuevo.", rating: 0, favorite: false, watchlist: true, watching: false, seasonRatings: [0, 0, 0] },
  { id: "spirited", name: "El viaje de Chihiro", year: 2001, kind: "anime", genre: "Fantasía", duration: "125 min", initials: "CH", synopsis: "Una niña entra en un mundo de espíritus y encuentra la valentía necesaria para ayudar a su familia.", rating: 0, favorite: false, watchlist: true, watching: false, seasonRatings: [] },
  { id: "perfect-days", name: "Perfect Days", year: 2023, kind: "pelicula", genre: "Drama", duration: "124 min", initials: "PD", synopsis: "La rutina de un hombre en Tokio revela la belleza de escuchar música, leer y prestar atención a lo cotidiano.", rating: 0, favorite: false, watchlist: false, watching: false, seasonRatings: [] },
  { id: "dark", name: "Dark", year: 2017, kind: "serie", genre: "Misterio", duration: "55 min / episodio", initials: "DA", synopsis: "Una desaparición conecta a varias familias de un pequeño pueblo con un misterio que cruza generaciones.", rating: 0, favorite: false, watchlist: false, watching: false, seasonRatings: [0, 0, 0] },
  { id: "look-back", name: "Look Back", year: 2024, kind: "anime", genre: "Drama", duration: "58 min", initials: "LB", synopsis: "Dos jóvenes encuentran en el dibujo un lugar para crecer y una amistad que cambiará su manera de ver el mundo.", rating: 0, favorite: false, watchlist: false, watching: false, seasonRatings: [] },
];

export interface UserList { id: string; name: string; description: string; titleIds: string[]; shared: boolean }
export const INITIAL_LISTS: UserList[] = [
  { id: "sundays", name: "Para un domingo", description: "Historias para ver sin prisa.", titleIds: ["past-lives", "perfect-days", "spirited"], shared: false },
  { id: "together", name: "Para ver juntos", description: "Nuestra próxima sesión de cine.", titleIds: ["dune", "arrival", "interstellar"], shared: true },
  { id: "another-world", name: "Otros mundos", description: "Un pequeño viaje fuera de aquí.", titleIds: ["frieren", "bebop", "dark"], shared: false },
];

export const CALENDAR_EVENTS = [
  { date: "2026-11-30", titleId: "frieren", episode: "T2 · Episodio 3", time: "18:00" },
  { date: "2026-12-03", titleId: "severance", episode: "T2 · Episodio 4", time: "20:00" },
  { date: "2026-12-07", titleId: "frieren", episode: "T2 · Episodio 4", time: "18:00" },
  { date: "2026-12-10", titleId: "the-bear", episode: "T3 · Episodio 1", time: "19:00" },
];
