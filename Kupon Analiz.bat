@echo off
title Kupon Analiz
echo Kupon Analiz aciliyor, veriler guncelleniyor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0guncelle.ps1"
start "" "%~dp0index.html"
