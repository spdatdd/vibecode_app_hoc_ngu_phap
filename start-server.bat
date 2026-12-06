@echo off
chcp 65001 >nul
cd /d "%~dp0"

set PORT=8765
echo ==================================================
echo   English Grammar Studio - Local Server
echo   URL: http://localhost:%PORT%/grammar-app.html
echo   Nhan Ctrl+C hoac dong cua so de tat server.
echo ==================================================
echo.

where python >nul 2>&1
if %errorlevel%==0 (
    python -m http.server %PORT%
    goto :end
)

where py >nul 2>&1
if %errorlevel%==0 (
    py -m http.server %PORT%
    goto :end
)

echo [Loi] Khong tim thay Python tren may. Vui long cai dat Python de chay server.
pause

:end
