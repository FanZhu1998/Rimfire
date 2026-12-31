#!/bin/bash
o=o/$(echo "$1" | tr "/" "_").o; if [ ! -f "$o" ] || [ "$1" -nt "$o" ]; then em++ $2 -c "$1" -o "$o" || echo "$1" >> o/err.txt; fi
