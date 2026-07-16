@echo off
setlocal enabledelayedexpansion

cd /D "%~dp0"

call book_md eval BookMd.Release.seed
