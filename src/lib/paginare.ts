// Citirea completă a unui tabel, pe pagini.
//
// Supabase taie orice răspuns la `Max rows` (1.000, implicit). `.limit(n)` NU
// ridică plafonul — îl coboară doar dacă n e mai mic. Deci `.limit(5000)` pe un
// tabel cu 3.000 de rânduri întoarce 1.000, fără nicio eroare și fără niciun
// semn că restul lipsește.
//
// Asta a mușcat de două feluri:
//
//   - La `cfo_metrics`, sortat crescător după zi: după încărcarea istoricului
//     Syrve (2.539 de rânduri doar `revenue_net`, din august 2024), cererea
//     întorcea primele 1.000 de rânduri — toate vechi — și casetele de azi
//     apăreau goale.
//   - La fluxul bancar, fără nicio sortare: se alegeau 1.000 de rânduri
//     oarecare din fereastră, iar încasările și plățile ieșeau pur și simplu
//     mai mici. Nimic nu arăta a eroare; cifrele erau doar greșite.
//
// De aceea: se citește pe pagini până vine una neplină.
//
// `Max rows` al proiectului e 50.000, ales de Andrei. Paginarea de aici
// funcționează la orice plafon — pagina rămâne de 1.000 indiferent de el.
//
// Ce se pierde cu plafonul ridicat: plafonul mic era plasa care făcea o citire
// nepaginată să se vadă repede, la 1.000 de rânduri. Acum o astfel de greșeală
// trece neobservată până la 50.000. Deci regula trebuie ținută de mână:
// citire nouă dintr-un tabel care crește → trece pe aici.
//
// ATENȚIE la sortare. Paginarea cere o ordine TOTALĂ, nu doar „după zi": dacă
// mai multe rânduri au aceeași valoare pe coloana de sortare, ordinea dintre
// ele nu e garantată de la o pagină la alta, și paginarea poate sări unele
// rânduri și dubla altele. Adaugă mereu o departajare până la o cheie unică.

export const PAGINA = 1000

// Plasă de siguranță: dacă sortarea ar deveni vreodată nedeterministă, bucla
// n-ar mai termina. 200 de mii de rânduri e cu mult peste orice am avea.
const MAXIM = 200_000

interface Pagina<T> {
  data: T[] | null
  error: { message: string } | null
}

export async function citesteTot<T>(
  cerere: (deLa: number, panaLa: number) => PromiseLike<Pagina<T>>,
): Promise<T[]> {
  const tot: T[] = []
  for (let start = 0; ; start += PAGINA) {
    const { data, error } = await cerere(start, start + PAGINA - 1)
    if (error) throw error
    const bucata = data ?? []
    tot.push(...bucata)
    if (bucata.length < PAGINA) return tot
    if (tot.length >= MAXIM) {
      throw new Error(`Prea multe rânduri (${tot.length}); citirea s-a oprit.`)
    }
  }
}
