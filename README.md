# TP Redis – API de produits avec Express et MongoDB

Cette API importe les produits de [DummyJSON](https://dummyjson.com/products) dans MongoDB. Redis met en cache chaque page de résultats pendant cinq minutes.

## Prérequis

- Node.js 22 ou supérieur et npm
- MongoDB en local sur le port `27017`
- Redis en local sur le port `6379`

## Installation et démarrage

Démarrez MongoDB et Redis sur votre machine, puis exécutez ces commandes dans un terminal.

```bash
git clone https://github.com/KhalidElhamidi/TP-Redis.git
cd TP-Redis
npm install
npm start
```

L’API écoute sur `http://localhost:3000`. Vous pouvez tester les deux routes directement dans votre navigateur.

## Endpoints

### 1. Importer les produits

[GET /seed/products](http://localhost:3000/seed/products)

L’API récupère tout le catalogue DummyJSON et ajoute uniquement les produits dont l’identifiant est absent de MongoDB. Relancez l’import pour vérifier que `inserted` vaut `0` si le catalogue est inchangé. Cette route accepte aussi la méthode `POST`.

### 2. Consulter les produits

[GET /products?limit=10&skip=0](http://localhost:3000/products?limit=10&skip=0)

- `limit` fixe le nombre maximal de produits à renvoyer (10 par défaut).
- `skip` indique le nombre de produits à ignorer (0 par défaut).

Pour consulter la deuxième page de 10 produits, utilisez [GET /products?limit=10&skip=10](http://localhost:3000/products?limit=10&skip=10).

## Vérifier le cache Redis

Ouvrez deux fois la même URL en moins de cinq minutes et comparez les champs de la réponse.

| Champ | Signification |
| --- | --- |
| `cache: "MISS"` | La page était absente du cache. L’API a lu les produits dans MongoDB. |
| `cache: "HIT"` | Redis a fourni la page déjà enregistrée. |
| `duration` | Temps de traitement de la requête en millisecondes, recalculé à chaque appel. |

Chaque URL possède sa propre entrée dans Redis. L’ajout de nouveaux produits invalide les pages précédemment enregistrées.

## Tests

Avec MongoDB et Redis en marche, lancez `npm test` pour vérifier l’import sans doublons, la pagination et le cache.
