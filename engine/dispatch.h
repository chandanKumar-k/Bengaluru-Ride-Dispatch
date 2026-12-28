#pragma once

// One instance owns one graph and one cost table. Serialize calls within a process.
// Distances are metres. Times are seconds. A -1 result means no valid answer.
#ifdef _WIN32
#define DISPATCH_API extern "C" __declspec(dllexport)
#else
#define DISPATCH_API extern "C" __attribute__((visibility("default")))
#endif

DISPATCH_API int reset_graph(int vertices);
DISPATCH_API int add_arc(int from, int to, int seconds, int metres, int road);
DISPATCH_API int route_from(int source, int by_distance);
DISPATCH_API int seconds_to(int vertex);
DISPATCH_API int metres_to(int vertex);
DISPATCH_API int previous(int vertex);
DISPATCH_API int via_road(int vertex);

DISPATCH_API int reset_jobs(int requests, int drivers);
DISPATCH_API int set_cost(int request, int driver, int seconds);
DISPATCH_API int assign_jobs(int optimal);
DISPATCH_API int driver_for(int request);
