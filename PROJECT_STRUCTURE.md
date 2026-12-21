# EcoPath project structure

```text
EcoPath/
├── datasets/                 # Source datasets and acquisition notes (ignored archives)
├── data/                     # Prepared JSON consumed by the current app
├── data_processing/          # OSM/CREA processing and validation scripts
├── routing/                   # Algorithm migration target
├── evaluation/                # Metrics and reproducible experiments
├── backend/                   # Future Python API scaffold
├── frontend/                  # Future React application scaffold
├── public/index.html          # Current working browser application
├── server.js                  # Current working Node.js API/server (port 3000)
└── package.json
```

The folders provide a clean destination structure while keeping the existing
prototype runnable. The routing algorithms still live in the current browser
application, and the active backend remains Node.js. Placeholders explicitly
document this to avoid implying that a Python/React rewrite or an independent
K-shortest implementation already exists. Reusable experiment scripts belong
in `evaluation/`; transient downloads and duplicate graph exports are not kept
in the project.
