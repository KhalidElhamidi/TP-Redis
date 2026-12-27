# API de produits avec Express, MongoDB et Redis

Cette API importe le catalogue DummyJSON dans MongoDB. Redis conserve chaque page pendant cinq minutes pour accélérer les lectures suivantes.

## Démarrage local

Installer Node.js 22 ou supérieur et Docker avec Compose. Dans le dossier du projet, exécuter les commandes suivantes.

```sh
docker compose up -d
npm ci
npm start
```

Si MongoDB et Redis fonctionnent déjà sur les ports locaux par défaut, ignorer la première commande.

## Essai dans un deuxième terminal

```sh
curl -X POST http://localhost:3000/seed/products
curl "http://localhost:3000/products?limit=2&skip=5"
curl "http://localhost:3000/products?limit=2&skip=5"
```

### Import

`POST /seed/products` charge [tous les produits](https://dummyjson.com/products?limit=0). La route accepte aussi GET pour un essai dans le navigateur. Un index unique sur `id` et des opérations MongoDB avec `upsert` et `$setOnInsert` préservent les produits existants. La réponse indique le nombre de produits reçus (`total`), ajoutés (`inserted`) et déjà présents (`existing`). Un nouvel ajout invalide les anciennes pages en changeant la version des clés Redis.

### Consultation

`GET /products` renvoie les produits par identifiant croissant. Les paramètres sont des entiers non négatifs. Une valeur incorrecte entraîne une réponse HTTP 400.

| Paramètre | Défaut | Rôle |
| --- | --- | --- |
| limit | 10 | Nombre maximal de produits. La valeur 0 renvoie tous les produits restants. |
| skip | 0 | Nombre de produits à ignorer au début. |

La réponse contient `products`, `total`, `limit`, `skip`, `cache` et `duration`. Pour une URL absente du cache, MongoDB fournit la page (`MISS`). Une seconde lecture de la même URL avant expiration utilise Redis (`HIT`). L’ordre des paramètres fait partie de la clé. La durée en millisecondes est recalculée pour chaque requête côté serveur, avant sérialisation JSON. Les erreurs ne sont jamais mises en cache.

## Configuration

| Variable | Valeur par défaut |
| --- | --- |
| PORT | 3000 |
| MONGODB_URI | mongodb://127.0.0.1:27017/catalog |
| REDIS_URL | redis://127.0.0.1:6379 |

## Tests

Avec les deux services locaux actifs, lancer `npm test`. Le test crée une base temporaire et utilise des clés Redis isolées. Il vérifie le double import, l’invalidation, la pagination, les réponses MISS puis HIT et le rejet d’un paramètre négatif. Il fonctionne sans accès à DummyJSON.

Pour arrêter les services Docker, lancer `docker compose down`.
