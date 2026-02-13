#!/bin/bash

echo "Limpiando sesión de WhatsApp..."

# Eliminar sesión antigua
if [ -d "data/sessions" ]; then
    rm -rf data/sessions/*
    echo "Sesión eliminada"
else
    echo "No se encontró directorio de sesiones"
fi

# Eliminar caché de Puppeteer (opcional)
if [ -d ".wwebjs_auth" ]; then
    rm -rf .wwebjs_auth
    echo "Caché de autenticación eliminado"
fi

if [ -d ".wwebjs_cache" ]; then
    rm -rf .wwebjs_cache
    echo "Caché de web eliminado"
fi

echo ""
echo "Sesión limpiada exitosamente"
echo "Ahora ejecuta: npm start"
echo "Deberás escanear el código QR nuevamente"

