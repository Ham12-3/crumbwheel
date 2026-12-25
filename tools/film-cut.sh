#!/bin/zsh
# Joins the filmed shots, their sound and the carol. Usage: zsh tools/film-cut.sh <parts dir> <out.mp4>
set -e
cd "${0:h}/.."
parts=${1:A}; out=${2:A}; raw=(-f f32le -ar 44100 -ac 2)
cd $parts
shots=([a-l]_*.h264(N))
cat $shots > film.h264
cat ${shots/.h264/.f32} > ride.f32
ffmpeg -v error -y $raw -i dry.f32 $raw -i send.f32 $raw -i room.f32 -filter_complex "[1][2]afir=gtype=gn[w];[w]volume=6dB[w2];[0][w2]amix=2:normalize=0[m]" -map "[m]" -c:a pcm_f32le music.wav
ffmpeg -v error -y $raw -i ride.f32 -i music.wav -filter_complex "[0]volume=${RIDE:-1.5},afade=t=in:d=0.3[r];[1]volume=${MUSIC:-0.85}[m];[r][m]amix=2:normalize=0,alimiter=limit=0.8:level=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,afade=t=out:st=59:d=1,apad,atrim=0:60[a]" -map "[a]" -c:a pcm_s16le mix.wav
ffmpeg -v error -y -r 60 -f h264 -i film.h264 -i mix.wav -map 0:v -map 1:a -c:v libx264 -preset slow -crf ${CRF:-20} -maxrate 4500k -bufsize 9M -pix_fmt yuv420p -r 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart -t 60 $out
