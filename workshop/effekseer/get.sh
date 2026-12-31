#!/bin/bash
# get.sh: Effekseer's source from GitHub, at the very state this game was made with
set -e; cd "$(dirname "$0")"; [ -d get/Dev ] && exit 0
rm -rf get; git init -q get; cd get; git remote add origin https://github.com/effekseer/Effekseer.git
git fetch -q --depth 1 origin b5700082b49bc5f919610880dafddc90211a9a4e; git checkout -q FETCH_HEAD
