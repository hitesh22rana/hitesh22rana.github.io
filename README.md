# Hitesh Rana

My personal portfolio website.

**Website:** [hitesh22rana.github.io](https://hitesh22rana.github.io/)

A portfolio site with my projects, AI-assisted experiments, work history, resume, and blogs under `blogs/`. Built with HTML, CSS, and JavaScript, using Geist, light and dark themes, and reduced-motion support.

Hosted on GitHub Pages from the root of the `main` branch. No build step is required.

## Search and sharing

`index.html` contains canonical, social-card, and Person/ProfilePage metadata. `social-preview.png` is used only for link previews. `robots.txt` and `sitemap.xml` expose the home page, the blogs index, and each post; section anchors are not separate pages.

`llms.txt` links to a Markdown snapshot in `llms-full.txt`. Update that snapshot whenever the biography, projects, work history, or blogs change. If the JSON-LD changes, update its SHA-256 hash in the Content Security Policy too.

Subscribe to portfolio updates at [feed.xml](https://hitesh22rana.github.io/feed.xml). Add new RSS items with unique GUIDs and publication dates when publishing updates; the feed is maintained alongside this static site.

## Blogs

Posts are hand-written HTML at `blogs/<slug>/index.html`, listed in the Writings section of `index.html` (the navbar anchors there as "blogs") and on the blogs index at `blogs/index.html`, served at `/blogs/`. There is no build step: code blocks are styled in `style.css` and diagrams are inline SVG in the site palette, animated in `motion.js` where it helps (reduced-motion and no-JS keep the finished diagram). The same footer markup is reused on every page, pinned to the bottom by the flex page layout in `style.css`. When adding a post, also add it to `blogs/index.html` (list and `blogPost` JSON-LD, then recompute that page's CSP hash), `sitemap.xml` (including the `/blogs/` lastmod), `feed.xml`, and `llms-full.txt`. If a post carries JSON-LD, put its SHA-256 hash in that page's Content Security Policy. Shared assets (`style.css`, `theme.js`, `gsap.min.js`, `motion.js`) are referenced with a `?v=` content hash (first 8 chars of SHA-256) on every page; when one changes, update its hash everywhere, or returning visitors keep the cached copy and new diagrams render static.
