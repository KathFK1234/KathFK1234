# Kanvas website: sending less CSS that nothing uses

https://www.kanvas.new is the website of Kanvas, a Meshery extension. It is built with Hugo, and its code is open.

## Reduce unused Font Awesome CSS

Merged on 31 December 2026: https://github.com/meshery-extensions/kanvas-site/pull/292

The problem (issue #271): PageSpeed reported CSS that the pages download and never use. Part of it was Font Awesome. The site keeps its own copy of the stylesheets, and two of them carried rules for hundreds of icons that no template names.

What I changed:

- Removed those rules from the two stylesheets: 2 files, 1 line added, 1,571 removed.
- Kept the 37 icons the templates name, and the base, sizing and accessibility rules.

What it did:

- Font Awesome CSS went from 106,320 to 16,447 bytes (22,863 to 3,093 gzipped).
- On the live site, PageSpeed's estimate for "Reduce unused CSS" went from 32 to 15 KiB on desktop and from 31 to 14 KiB on mobile.
- The performance score stayed about where it was: 99 and 99 on desktop, 86 and 87 on mobile. The gain is in what visitors no longer download, not in the score.

How I checked it: all 37 icons, compared pixel by pixel before and after, at 1366 and 390 px wide. Nothing moved.

The cost: a new icon now needs its rule added to these files too.
