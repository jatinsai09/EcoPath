# Routing algorithms

The active routing implementations currently live in `frontend/public/index.html`
and are executed in the browser against the same road graph. They include
fastest-path Dijkstra, A* with a straight-line lower-bound heuristic,
pollution-weighted Dijkstra, and Pareto label-setting. These files are kept as
module placeholders until the browser app is migrated with parity checks.

The current prototype does not implement a separate Yen/K-shortest-path
algorithm. Do not label Pareto alternatives as K-shortest paths.
