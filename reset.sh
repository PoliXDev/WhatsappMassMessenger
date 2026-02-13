#!/bin/bash

# Reset progress to start from first contact

echo "Reseteando progreso..."

cat > .state/progress.json << EOF
{
  "currentIndex": 0,
  "totalContacts": 0,
  "lastProcessedAt": null,
  "completed": false,
  "lastContact": null
}
EOF

echo "Progreso reseteado"
echo "El próximo mensaje comenzará desde el contacto #1"
