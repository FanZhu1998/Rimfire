#!/bin/bash
# the exporter: the part of Effekseer's editor that writes effect files, as a small command. needs the .NET SDK
set -e; cd "$(dirname "$0")"; ../get.sh; rm -rf core; cp -r ../get/Dev/Editor/EffekseerCore core; rm -f core/*.csproj; python3 patch.py; dotnet build -v q -c Release -o out efkc.csproj
