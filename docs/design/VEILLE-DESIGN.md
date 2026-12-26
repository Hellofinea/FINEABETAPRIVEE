# Veille design — dégradés pellicule et ressources (26/12/2026)

## Livré : `<finea-gradient>`

- Composant : `/finea-gradient.js` (code original, sans dépendance, compatible avec la CSP actuelle).
- Démo : `docs/design/finea-gradient-demo.html`.
- Référence : vidéo « 10 dégradés pellicule » (@guanmo_ai), 24 s, 60 i/s, 1 440 images.

| Preset | Nom | Clair | Médium | Profond | Noir |
|---|---|---|---|---|---|
| `paris` | Parisian Dawn | #F8F2EC | #D6A4A8 | #5E758E | #171C24 |
| `nordic` | Nordic Winter | #EFF4F6 | #9CB8C6 | #335B5E | #0D171C |
| `tokyo` | Tokyo Midnight | #F4E6D2 | #E59654 | #1F6E6A | #0A1114 |
| `california` | California Haze | #FCE3C4 | #E08266 | #6A587B | #181722 |
| `hongkong` | Hong Kong 1962 | #F7DFC2 | #B23532 | #265952 | #120A0A |
| `arrakis` | Arrakis Gold | #FAF0DC | #E2AF6F | #9E5B34 | #1A130F |
| `ocean` | Ocean Solitude | #EAF3F5 | #78B0BE | #244A73 | #07111F |
| `silver` | Silver Gelatin | #F4F3EE | #BAB8B1 | #545558 | #0D0E10 |
| `roman` | Roman Afternoon | #FAF1E1 | #D97B54 | #5E6B47 | #1C1612 |
| `seoul` | Seoul Afterglow | #F2EDF6 | #D47B9E | #3A589C | #0C1020 |
| **`finea`** | FINEA Souveraineté | #FAF7F2 | #C9A961 | #142D5E | #061533 (accent #2EC4B6) |

Anatomie relevée : front en S (balayage 1,95 s, `1-(1-x^1,4)³`), plis dans le sillage,
faisceau qui pivote de +50° à −28° sur 12 s, reflets de tranche, fondu de 0,35 s entre
palettes. La vidéo coupe sur la musique (1,9 à 3 s) ; le composant utilise la moyenne, 2,4 s.

### Brancher le composant dans FINEA.html

1. Avant `</body>` : `<script src="/finea-gradient.js" defer></script>`
2. Dans `sw.js` : ajouter `'/finea-gradient.js'` à `CORE` **et** changer `CACHE_VERSION`.
3. Emplacements conseillés : `.auth-deco` (`variant="ambient"`), anneau du score
   (`progress="0.64"`), en-tête de la page Architecte. Pas derrière un tableau de chiffres.

## Ressources analysées

| Source | Licence | Verdict | À retenir |
|---|---|---|---|
| [halation](https://github.com/AR13X3/halation) | **AGPL-3.0** | Outil oui, code non | Copier son code dans FINEA imposerait d'en publier les sources. L'app en ligne reste utile pour produire images et boucles vidéo (réseaux, PDF). |
| [wensity-shadcn-registry](https://github.com/ksparth12/wensity-shadcn-registry) | MIT | React seulement | Inutilisable tel quel dans FINEA (HTML/JS pur). Bons modèles : `count-up-animation`, `text-blur-reveal`, `number-input`. |
| [vanta](https://github.com/tengbao/vanta) | MIT | Écarté | Impose three.js ou p5 en plus ; dernier commit en 2023 ; rendu daté. |
| [WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) | MIT | Ponctuel | Bel effet pour une page événement. Trop gourmand en continu sur mobile ; retirer Google Analytics et les liens promo avant usage. |
| [lamina](https://github.com/pmndrs/lamina) | MIT | Écarté | Archivé par son auteur, qui le juge lent et peu fiable. |
| [cinematic-scroll](https://github.com/Motionsites-AI/cinematic-scroll) (lien t.co) | MIT | **Récupéré** | `ressources/cinematic-scroll/` : règles de scroll narratif, et brief « Energy Fibres » (fibres dorées sur fond sombre qui finissent en tableau de bord), le plus proche de FINEA. |
| [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (lien t.co) | MIT | Inspiration | Fiches `DESIGN.md` de Stripe, Wise, Revolut, Mercury. Le format est à reprendre pour FINEA, pas les identités. |
| [cinetic](https://github.com/Leonxlnx/cinetic) | MIT | **Récupéré** | `ressources/cinetic-studio/` (v3, commit 3f7836b) : skill de motion design pour films de lancement, démos et explications. Pour les vidéos FINEA, pas pour l'app. Le kit Remotion v2 du même dépôt est laissé de côté (remplacé par Studio, contient des logos de marques tierces). |
| [saaspo.com](https://www.saaspo.com/) (lien t.co) | — | Non analysé | Galerie de sites SaaS, hors du réseau autorisé pendant l'analyse. |

`el.seek(secondes)` permet de piloter le dégradé au scroll, selon les règles de `craft.md`.

### Utiliser Cinetic Studio

- Dans Claude Code : `/plugin marketplace add Leonxlnx/cinetic`, puis `/plugin install cinetic@cinetic`.
- Scripts : Python 3.10+, FFmpeg, et `numpy scipy skia-python uharfbuzz opencv-python-headless`.
- Statut : code relu par recherche ciblée (aucun appel réseau), **scripts non exécutés**.
- Musiques de `catalog.json` : chaque titre a sa propre licence ; créditer les CC BY 4.0.
- À adapter pour FINEA : le skill impose des polices sans empattement, alors que FINEA titre en Cormorant Garamond. Le préciser dans le brief.
