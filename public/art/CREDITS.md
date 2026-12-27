# Art credits

`pnpm art` cuts these out, turns them grey and tones them. The originals stay in `raw/`, which is not in git.

| File        | Work                                                                                      | Source                                                   | Licence             |
| ----------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------- |
| `bull.jpg`  | Bull, crèche figure, painted terracotta, 18th century, The Met, accession number 69.294.1 | <https://www.metmuseum.org/art/collection/search/205161> | Public domain (CC0) |
| `bear.jpg`  | Bronze bear, Japan, c. 1900–1947, Cleveland Museum of Art, accession number 1947.576      | <https://clevelandart.org/art/1947.576>                  | Public domain (CC0) |
| `judge.jpg` | Marble head, The Met                                                                      | <https://www.metmuseum.org/art/collection/search/248311> | Public domain (CC0) |

The judge's and the bear's links and licences come from the metadata inside the photo files. The bear's was also checked against the museum's open access API on 24 December 2026 (`share_license_status: CC0`). The bull's was checked against the Met's open access API on 27 December 2026 (`isPublicDomain: true`).

The bull is mirrored to face left, and stands without its rock base. A rock in front of it hides the hoof of its near hind leg in the photo, so that hoof is a copy of the other hind hoof (`scripts/art-repairs.ts`).
