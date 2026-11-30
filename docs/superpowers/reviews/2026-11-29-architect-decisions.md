# Campsites Task 15: architect decisions (2026-11-29)

Task 15 adds the Help page, the header "?" and the About Us link (spec 2 change #7, spec 9 Help; design `~/plans/2026-11-29-campsites-help-page-design.md`). Frontend only.

## Must answer before doloop.sh

(No open item. Ralph's Campsites stack already has `0028` and the dev seed from Task 14; the gate resets and reseeds it on every step.)

- [x] D6: **The "?" didn't fit as the admin at 1100px** (the header wrapped to 140px). Options: A tighten the pills between 640 and 1240px | B the spec's fallback, About Us only | C hide it for admins there. **Shawn picked A (2026-11-29).** (task.md: Step 2; spec 2 change #7.)

## Default stands unless you object

D7: **The pill tightening runs to 1300px**, not 1240px (plan adversary F4: from 1240px the CAMPSITES label comes back, and the admin's header needs the room up to about 1265px). Lisa's call within Shawn's option A; `help-check.mjs` case 1 proves one row at 1250px and 1290px. Other: raise the label's breakpoint instead. (task.md: Step 2; spec 2 change #7.)


D1: **The "?" sits first among the user pills, for everyone** (before Account / Sign in). Other: last, after Sign out. (task.md: Step 2.)

D2: **The "?" is a round `.nav-pill`** (44px, "?" at 20px) named "Help", not the word "Help", to save header room. Other: the word "HELP" as a pill (wider; may break the 1024px one-row fit). (task.md: Step 2; spec 2 change #7.)

D3: **About Us gets the link too** ("New to Campsites? How to use Campsites."), even though the header has room. Other: only the header. (task.md: Step 2.)

D4: **The jump links scroll themselves and move focus to the heading,** keeping `href="#id"` for the address. Other: the router's fragments with anchor scrolling, which only moves the window. (task.md: Step 1, `jump()`.)

D5: **The Help text is fixed in the template** (no CMS, no screenshots), and `help-check.mjs` case 4 ties its bold names to the app's real labels. Other: a Markdown file rendered at runtime. (task.md: Step 1.)
