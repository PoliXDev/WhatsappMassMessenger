#!/bin/bash

echo "Limpiando procesos previos..."

# Matar procesos de Chrome/Chromium
pkill -f chrome 2>/dev/null || true
pkill -f chromium 2>/dev/null || true
sleep 1

# Eliminar archivos de bloqueo
find data/sessions -name "SingletonLock" -delete 2>/dev/null || true
find data/sessions -name "SingletonSocket" -delete 2>/dev/null || true
find data/sessions -name "SingletonCookie" -delete 2>/dev/null || true

echo "Listo para iniciar"
echo ""

# Iniciar el sistema
npm start

