#!/bin/zsh
# Makes the figures of the hunt (`?jakt`): scripts/people/make.sh <work folder> [name ...]
# The work folder holds what is downloaded, never in the repository: `bl/` (a Blender profile with the MPFB extension),
# `assets/sys/` (MakeHuman's system assets) and `ual/` (Quaternius' Universal Animation Library), all CC0 (README.md).
set -e
export PEOPLE_WORK=${1:A} BLENDER_USER_RESOURCES=${1:A}/bl
here=${0:A:h}; export PEOPLE_OUT=$here/../../src/game/city/hunt/people
while read -r line; do
  name=$(echo $line | jq -r .name)
  [[ $# -gt 1 && -z ${${@:2}[(r)$name]} ]] && continue
  for step in build finish; do blender -b --python-exit-code 1 --python $here/$step.py -- "$line" > $PEOPLE_WORK/log-$name-$step.txt 2>&1 </dev/null || { grep -E "Error|line " $PEOPLE_WORK/log-$name-$step.txt | tail -5; exit 1; }; done
  # The hunter's jacket is made into a raincoat afterwards.
  [[ $name == mira ]] && blender -b --python-exit-code 1 --python $here/coat.py -- $PEOPLE_OUT/mira.glb $PEOPLE_OUT/mira.glb > $PEOPLE_WORK/log-mira-coat.txt 2>&1 </dev/null
  echo "$name $(grep -E '^(TRIS|SIZE)' $PEOPLE_WORK/log-$name-finish.txt | tr '\n' ' ')"
done < $here/people.jsonl
