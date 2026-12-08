# TripKhata design system — "Travel Journal"

The Travel Journal direction replaces the original sticker-pop interface with a calmer, more distinctive travel editorial style.

## Look

| Token        |     Value | Use                              |
| ------------ | --------: | -------------------------------- |
| `cream`      | `#F4EFE3` | page background                  |
| `paper`      | `#FFFDF7` | cards and inputs                 |
| `ink`        | `#23372F` | primary text and icon color      |
| `cobalt`     | `#245B51` | links, focus and strong emphasis |
| `tangerine`  | `#DF6D3A` | primary actions and warm accents |
| `pop-yellow` | `#E8C56B` | highlights and postcard details  |
| `pop-mint`   | `#9BC6AD` | positive/received states         |
| `pop-pink`   | `#DC9A91` | owed states                      |
| `pop-lilac`  | `#BBB1CF` | secondary charts and labels      |
| `pop-sky`    | `#93BAC2` | map and route accents            |
| `hairline`   | `#DDD3C1` | subtle card dividers             |

- **Typography:** Fraunces for editorial headings and DM Sans for interface text.
- **Surface:** warm paper with subtle line texture and sparse radial washes.
- **Borders:** fine ink or hairline borders rather than thick outlines.
- **Corners:** 20–30px for major cards, 12–16px for controls.
- **Depth:** soft, low-offset shadows suitable for postcard and paper surfaces.
- **Charts:** exact number legends and tables supplement color.
- **Icons:** Lucide icons with restrained 2px strokes.
- **Motion:** short press and hover transitions, with reduced-motion support.

## Layout

| Breakpoint   | Navigation                                   | Content                          |
| ------------ | -------------------------------------------- | -------------------------------- |
| `< 768px`    | Bottom trip tabs with central expense action | Single column, 16px side padding |
| `768–1023px` | Bottom trip tabs                             | Two-column grids where useful    |
| `>= 1024px`  | 256px left trip sidebar                      | Maximum 1280px content width     |

Rules:

- Touch targets are at least 44px.
- Inputs remain at least 44px tall.
- Mobile forms use drawers; desktop forms use dialogs or sheets.
- Every list includes loading, empty and error states.
- Semantic text accompanies every balance or chart color.
- Screens use safe-area padding for mobile navigation.

## Components

- Trip summaries resemble journal entries or postcards.
- Route cards combine a visual sequence with the selected travel mode.
- Expense totals use tabular `money` formatting.
- Small status labels are used for live, demo and closed states.
- Dialog and drawer surfaces remain paper-toned and responsive.

## Public URLs

- Live app: https://tripsplit-gdg.azurewebsites.net
- Demo: https://tripsplit-gdg.azurewebsites.net/demo
- GitHub: https://github.com/omronte/tripsplit-gdg-hackathon
