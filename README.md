# Bengaluru-Ride-Dispatch

A C++17 dispatch simulator for 32 Bengaluru landmarks, 70 road connections and 14 fictional drivers. Compare routes, match multiple riders to cars, then run the plan on an interactive map.

![Dark dashboard showing the 9.8 km route from Jayanagar to Indiranagar, a ₹186 Mini fare and a six-minute pickup](docs/dispatch-dark.jpg)

**Open `index.html` to start.** The file includes the routing engine, map, fonts and icons. The simulation runs offline in a modern browser without Python, a compiler, an API key or a separate executable.

## Quick start on Windows

From PowerShell, use a fresh folder to avoid opening an older copy of the project.

```powershell
git clone https://github.com/chandanKumar-k/Bengaluru-Ride-Dispatch.git
Set-Location .\Bengaluru-Ride-Dispatch
python app.py --port 0
```

Python 3.10 or newer opens a free local port and prints the address. Use the new browser tab. The title should say **Bengaluru-Ride-Dispatch**. Select **Ask Milo** at the bottom right, or use the chat icon on smaller screens. No model download is needed for the ride guide.

If an old tab still shows the desktop version or a map without Milo, stop the old server with Ctrl+C and run the commands from this checkout. When using a ZIP, extract the entire archive first and open the folder containing `app.py`, `milo.py` and `index.html`. If you edited the web source, run `python tools/build.py` to refresh the bundled HTML.

## Light and dark modes

The dashboard opens in dark mode on first use. Select the **sun** next to Help to try the daylight map. Select the **moon** to return to dark mode. You can also tab to the button and press Enter.

The map updates in place. A theme change keeps your zoom, route, requests and playback state. The browser saves the preference separately from trip data, so **Reset simulation** keeps your theme. With browser storage disabled the choice lasts until you reload.

## Ask Milo

Select **Ask Milo** at the bottom right of the map. On a phone, look for the smiling chat bubble in the top bar. Use the suggested questions or type your own. Enter sends a question, Shift+Enter adds a line and Escape closes the panel. The circular arrow starts a fresh conversation.

Try a conversation with the original fleet in normal traffic.

1. Ask “Fare from PESU?” and choose **Silk Board**. A Mini costs ₹194 for 24 minutes in the car, with pickup time shown separately.
2. Ask “What if it rains?” Milo compares all three scenarios and leaves the map settings alone.
3. Ask “What about an XL?” and select **Preview ride**. Check the new price and driver in Dispatch. Only **Dispatch ride** starts the simulation.
4. Open Milo again and ask “Where is my cab?” The live strip updates as the simulation clock runs. A chat reply records the estimates at the time you asked.

![Milo compares Mini fares from PESU E-City Campus to Silk Board in normal traffic, at rush hour and in rain](docs/milo-rain.jpg)

The default guide runs inside the HTML file. It recognizes the map’s 32 landmarks, common aliases and follow-up questions in English. It looks up app instructions using TF-IDF similarity and gets actual simulated estimates from the same graph and fleet planner as the dashboard. It can miss unfamiliar wording. Try the name on the map, **List landmarks**, **Compare batch** or **How do I cancel?** Chat history is held in memory. Closing the panel keeps it, while reloading the page or resetting the simulation clears it.

### Optional local AI for open-ended questions

The dashboard and ride guide work without an installation. For generative replies, install [Ollama](https://ollama.com/download/windows), open it, and use PowerShell in the project folder. The first command downloads [Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b) once. The model is separate from this project.

```powershell
ollama pull qwen2.5:1.5b
python app.py --ai
```

Use the browser window opened by Python. Look for **Ride guide + local AI** under Milo’s name. The standalone file always uses the built-in guide. To ask the model directly, type `/ai Why might assigning the nearest car increase the total wait for three riders?` Or select **Explain more** after a guide response. The optional model also handles questions outside the guide’s vocabulary. Replies stream as text. Press the square stop button to interrupt a response.

In AI mode the Python launcher sends the last three question-and-answer pairs, the current question and a small simulation snapshot to Ollama on this computer. Keep personal data out of chat. The model has no tools for taking actions. It can make mistakes, so use the Dispatch panel for final numbers. For the default guide alone, launch without `--ai`.

If a model reply fails, run `ollama list` to check the exact model name. Start Ollama if it has stopped. If needed, use `ollama serve` in a separate terminal when no Ollama service is already running. Then retry your question. The guide still works if Ollama is offline.

## Try the three-ride demo

1. Start with normal traffic and the original fleet. If you've used the simulator before, export any trips you want to keep, then choose **Analytics → Reset simulation**.
2. Select **Dispatch → Batch mode → Load sample**. Each rider needs a Mini.
3. Compare the two strategies. The table shows the time from each driver's starting point to pickup.
4. Select **Dispatch 3 matched rides**. Watch the cars move, change playback speed or use **Trips** to skip to arrival. Check **Analytics** for the completed fares and a CSV export.

![Light-mode map of three matched rides with combined pickup times of 61 minutes for nearest-first and 32 minutes for optimized matching](docs/batch-dispatch-light.jpg)

| Pickup | Nearest available in request order | Optimized together |
| --- | --- | --- |
| Jayanagar | Arjun · 6 min | Kavya · 12 min |
| JP Nagar | Ramesh · 19 min | Arjun · 10 min |
| PESU E-City Campus | Kavya · 36 min | Ramesh · 10 min |
| **Combined wait** | **61 min** | **32 min** |

The first rider waits six extra minutes so the other two can save 35 minutes between them. This illustrates a trade-off. Minimizing total wait can increase one person's wait. The native API lets you cap individual waits.

## More experiments

- **Compare two routes.** On a fresh launch, open **Route details** for Jayanagar to Indiranagar. Fastest takes 25 minutes over 9.8 km. Shortest takes 36 minutes over 9.2 km. Pickup time is separate.
- **Change road conditions.** Try Rush hour, then open **Closures → Road list** and close Jayanagar to Dairy Circle. Reopen the road or switch to Rain. New quotes react immediately. A ride already in progress keeps the route it booked.
- **Test dispatch constraints.** In **Fleet**, take an available driver off duty, then plan another ride. A busy, offline or incompatible car cannot receive a booking. If supply runs out, unmatched requests stay in the batch.
- **Follow the fleet.** Choose Mini, Sedan or XL and click the driver card to override the nearest driver. Cancel a ride to release the car at the last landmark it reached. Completed rides release cars at the destination. Only completed rides contribute fares.

## What the numbers mean

The city is a schematic. Road connections, travel times, fares, driver identities, ratings and traffic profiles are synthetic. Landmark coordinates are approximate. The simulator runs locally. Opening **View on OpenStreetMap** or downloading the optional language model requires internet access. The app has no live GPS, commercial bookings or payments.

The speed control starts at 60×. The simulation clock pauses while a dialog is open or the tab is hidden. Skipping to arrival advances the clock for **all** cars. The browser stores fleet positions, trips and road conditions locally when storage is available. Use one tab at a time. Moving the HTML file or switching browsers can start a separate session. Export CSV before resetting.

## Windows 11 and VS Code

Right-click the ZIP, choose **Extract All**, then open the extracted folder that contains `index.html` in VS Code. You can double-click the file in Explorer or run this PowerShell command from the project folder.

```powershell
Start-Process .\index.html
```

For a consistent local address or if file previews block scripts, launch the included local server with Python 3.10 or newer. It uses only the standard library.

```powershell
python app.py
```

The dashboard opens at [127.0.0.1:8787](http://127.0.0.1:8787/). Press Ctrl+C in the terminal to stop it. If the port is occupied, run `python app.py --port 8790`. Use `py` in place of `python` if that is how Windows finds Python.

## How it works

| File | Responsibility |
| --- | --- |
| `engine/dispatch.cpp` and `dispatch.h` | Directed adjacency list, binary min-heap, shortest paths and bipartite matching. |
| `web/city.json` | Landmarks, road weights, traffic sensitivity, fleet and fare tables. Array positions are stable IDs. |
| `web/engine.js` | Loads the graph, caches shortest-path trees, computes eligible pickup costs and quotes. |
| `web/map.js` and `web/app.js` | Interactive canvas, driver movement, bookings, history and exports. |
| `web/chat.js` and `web/chat.css` | Chat panel, live trip summary, quick replies, safe text rendering and streamed responses. |
| `web/guide.js` and `web/advisor.js` | Local FAQ search, conversation context, stop recognition and engine queries. |
| `milo.py` | Optional local AI bridge with request limits and a fixed loopback destination. |
| `web/dispatch.wasm` | Browser build of the C++ engine. The help panel shows the current runtime. |
| `web/compat.js` | Backup for browsers that restrict WebAssembly. Uses a dense Dijkstra search and subset dynamic programming for up to six requests. |
| `native.py` and `app.py` | Optional local HTTP service and native C++ bridge. The UI runs independently. |
| `uber_api.cpp` | Original eight-stop command-line interface, now backed by the shared C++ engine. |

### Routing

Each physical connection produces two directed arcs. A closure removes both arcs. Normal traffic uses base times. Rush hour adds 28% per load unit in the listed direction and 18% in reverse. Rain adds 20% plus 8% per load unit. Distances stay fixed.

Dijkstra's algorithm prioritizes travel time and breaks ties by distance. Shortest mode swaps the priorities. Driver pickup always minimizes time. Reusing a search tree for each origin and mode avoids a separate search for every driver–rider pair. A change to traffic or closures clears the browser cache. Each heap-based search takes O((V + E) log E) time on this graph, including stale heap entries.

### Matching

Nearest first processes riders in list order. Batch mode builds a matrix with one row per request and one column per driver. The cost is eligible pickup time in seconds. Another column per request allows a rider to remain unmatched. The penalty for one unmatched request exceeds every feasible batch's combined wait. Invalid pairings cost even more.

The rectangular Hungarian algorithm therefore maximizes the number served before minimizing total pickup time. With R riders and D drivers, assignment takes O(R² × (D + R)) time. Bounded arrays support 128 vertices, 2,048 directed arcs, 32 requests and 64 drivers in C++. The interactive screen caps batches at six so the routes stay readable.

The optimizer solves one snapshot. It cannot predict future requests, share a car across concurrent riders or guarantee fairness over a whole day.

## Reproducible comparison

The sample above deliberately illustrates a large difference. A separate experiment uses 1,000 six-request batches, random distinct endpoints per ride, three Mini requests, two Sedan requests and one XL request per batch. It cycles through all three traffic profiles. Each batch starts with the same full fleet, with no closures. Seed 560100 fixes the inputs.

| Metric | Nearest first | Optimized |
| --- | ---: | ---: |
| Served requests | 6,000 | 6,000 |
| Mean pickup minutes per rider | 16.57 | 15.91 |
| Total pickup seconds | 5,965,137 | 5,727,736 |

The optimizer improved 312 batches and tied 688, reducing simulated pickup time by **3.98%**. This measures wait in the model. Real fleet performance would require real trip and traffic data. [Recorded output](docs/benchmark.json) and [experiment code](tools/benchmark.py) are included.

## Optional developer tools

Only native experiments need a C++17 compiler. Put `g++` or `clang++` on PATH. On Windows use a compiler targeting the same architecture as Python. Native mode builds a shared library under `build/` on first use.

```powershell
python -m tools.benchmark
python app.py --native --no-browser
```

With the server running, use a second PowerShell terminal in the same folder.

```powershell
$base = "http://127.0.0.1:8787"
Invoke-RestMethod "$base/api/health"
$body = Get-Content -Raw .\examples\batch.json
$result = Invoke-RestMethod "$base/api/plan" -Method Post -ContentType "application/json" -Body $body
$result | ConvertTo-Json -Depth 8
```

`GET /api/city` returns the ID tables. `POST /api/plan` accepts JSON up to 32 KiB and returns a stateless quote. It reads the original fleet each time. Browser bookings stay in the browser. The service binds to loopback and serializes native calls because the shared C++ library owns one graph and one cost matrix.

| JSON field | Allowed values |
| --- | --- |
| `rides` | Required array of 1–32 objects with distinct integer `pickup` and `drop` IDs in 0–31 per ride. |
| `rides[].vehicle` | 0 Mini, 1 Sedan, 2 XL. Default 0. |
| `rides[].mode` | 0 fastest, 1 shortest. Default 0. |
| `scenario` | 0 normal, 1 rush hour, 2 rain. Default 0. |
| `offline`, `closed` | Optional arrays of driver IDs 0–13 and road IDs 0–69 respectively. |
| `max_pickup_s` | Optional integer from 0 to 86,400. Default 86,400. |

`greedy` and `optimized` include the served count, total seconds and driver IDs in request order. A driver ID of –1 denotes an unmatched request. `rides` contains the optimized pickup and passenger paths in seconds, metres and landmark IDs. Unavailable paths and unassigned drivers are null.

### Rebuild after editing

```powershell
# Rebundle web changes with the included WebAssembly binary
python tools/build.py

# Recompile the C++ core and bundle it after editing engine/ (tested with Zig 0.14.1)
python tools/build.py --compile
```

Edit the source under `web/` or `engine/`. The build overwrites `index.html`. Restart the local server after native edits. If the compiler cannot be found, the bundled dashboard remains usable.

### Run checks

From the project root with Python 3.10+, a C++17 compiler and Node.js 18+ on PATH, run the following. No package installation is needed.

```powershell
python -m unittest discover -s tests -v
```

The chat tests include multi-turn conversations, all 992 distinct ordered landmark pairs, live simulation changes and an Ollama protocol stub. No model is downloaded or run by these tests. Use Node 18 or newer for the JavaScript tests.

The engine tests cover 10,240 route queries against Floyd–Warshall, 500 small assignment matrices against exhaustive search, 100 native vs WebAssembly batches, fallback matching on UI-sized cases, input limits, disconnected routes, the sample, 3,584 original input combinations and concurrent HTTP calls.

### Original CLI

```powershell
g++ -std=c++17 -O2 uber_api.cpp engine/dispatch.cpp -o uber_api.exe
"0 4 2 6" | .\uber_api.exe
```

The input order is pickup, destination, driver 1 and driver 2. The response `1|10|32|0,2,3,4` gives the selected driver, pickup minutes, ride minutes and path. IDs 0–7 follow the original landmark order. Supply one query per line.

## Credits

Developed from [Chandan Kumar K's original dispatch project](https://github.com/chandanKumar-k/Bengaluru-Ride-Dispatch/tree/358a1746ad6868f89ea0b16c2d1c7a7cb0addc51). This revision replaces the desktop GUI and its missing executable dependency with the portable dashboard. The original eight-stop CLI remains available.

The bundle contains [Lucide icons](web/Lucide.LICENSE), [Inter](web/fonts/Inter.LICENSE) and [Space Grotesk](web/fonts/SpaceGrotesk.LICENSE). Their notices are embedded in the single-file app.
