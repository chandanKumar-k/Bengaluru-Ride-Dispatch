// Original four-integer pipe interface, now using the shared, checked solver.
// Compile with engine/dispatch.cpp. No other files needed at runtime.
#include "engine/dispatch.h"
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <algorithm>

int main() {
    reset_graph(8);
    const int roads[][3] = {
        {0,1,7},{0,2,10},{1,3,25},{2,3,14},{3,4,8},
        {3,5,12},{4,5,10},{5,7,18},{3,6,35},{6,7,22}
    };
    for (int i = 0; i < 10; ++i) {
        auto [a,b,minutes] = roads[i];
        add_arc(a,b,minutes*60,1,i);
        add_arc(b,a,minutes*60,1,i);
    }
    std::string line;
    while (std::getline(std::cin, line)) {
        std::istringstream input(line);
        int pickup, drop, d1, d2;
        std::string extra;
        if (!(input >> pickup >> drop >> d1 >> d2) || input >> extra ||
            std::min({pickup,drop,d1,d2}) < 0 || std::max({pickup,drop,d1,d2}) > 7) {
            std::cout << "ERROR|expected four node IDs in 0..7" << std::endl;
            continue;
        }
        // The original graph is undirected, so one search serves all three queries.
        route_from(pickup, 0);
        int first = seconds_to(d1), second = seconds_to(d2);
        std::cout << (first <= second ? 1 : 2) << '|' << std::min(first,second)/60
                  << '|' << seconds_to(drop)/60 << '|';
        std::vector<int> path;
        for (int v = drop; v != -1; v = previous(v)) path.push_back(v);
        for (auto it = path.rbegin(); it != path.rend(); ++it) {
            if (it != path.rbegin()) std::cout << ',';
            std::cout << *it;
        }
        std::cout << std::endl;
    }
}
