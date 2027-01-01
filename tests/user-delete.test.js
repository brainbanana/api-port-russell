"use strict";

const {
    test,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");

const userDeletionService = require(
    "../services/userDeletion"
);


// ==========================================
// DONNEES FICTIVES
// ==========================================

const REQUESTER_ID = "507f1f77bcf86cd799439011";
const TARGET_ID = "507f1f77bcf86cd799439012";


// ==========================================
// SIMULATION DU CONTEXTE EXPRESS
// ==========================================

function creerContexte() {

    const req = {

        params: {
            id: TARGET_ID
        },

        user: {
            id: REQUESTER_ID
        }
    };

    const res = {

        statusCode: null,
        body: null,
        headers: {},

        status: mock.fn(function (code) {

            this.statusCode = code;

            return this;
        }),

        json: mock.fn(function (body) {

            this.body = body;

            return this;
        }),

        set: mock.fn(function (name, value) {

            this.headers[name] = value;

            return this;
        })
    };

    const next = mock.fn();

    return {
        req,
        res,
        next
    };
}


// ==========================================
// SIMULATION DU SERVICE TRANSACTIONNEL
// ==========================================

function simulerService(resultat, erreur = null) {

    const serviceMock = mock.method(

        userDeletionService,

        "deleteUserSafely",

        async () => {

            if (erreur) {

                throw erreur;
            }

            return resultat;
        }
    );

    // Rechargement du controleur apres simulation
    delete require.cache[
        require.resolve("../controllers/user")
    ];

    const {
        deleteUser
    } = require("../controllers/user");

    return {
        deleteUser,
        serviceMock
    };
}


// ==========================================
// NETTOYAGE DES SIMULATIONS
// ==========================================

afterEach(() => {

    mock.restoreAll();

    delete require.cache[
        require.resolve("../controllers/user")
    ];
});


// ==========================================
// VALIDATION DE L'AUTHENTIFICATION
// ==========================================

// Test 1
test("Un utilisateur non authentifie est refuse", async () => {

    const { req, res, next } = creerContexte();

    delete req.user;

    const {
        deleteUser,
        serviceMock
    } = simulerService();

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Authentification requise"
    });

    assert.equal(
        serviceMock.mock.callCount(),
        0
    );
});

// Test 2
test("Un identifiant demandeur absent est refuse", async () => {

    const { req, res, next } = creerContexte();

    req.user = {};

    const {
        deleteUser,
        serviceMock
    } = simulerService();

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.equal(
        serviceMock.mock.callCount(),
        0
    );
});

// Test 3
test("Un identifiant demandeur invalide est refuse", async () => {

    const { req, res, next } = creerContexte();

    req.user.id = "identifiant-invalide";

    const {
        deleteUser,
        serviceMock
    } = simulerService();

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.equal(
        serviceMock.mock.callCount(),
        0
    );
});


// ==========================================
// VALIDATION DES PARAMETRES
// ==========================================

// Test 4
test("Un identifiant cible invalide retourne 400", async () => {

    const { req, res, next } = creerContexte();

    req.params.id = "identifiant-invalide";

    const {
        deleteUser,
        serviceMock
    } = simulerService();

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.deepEqual(res.body, {
        error: "Identifiant utilisateur invalide"
    });

    assert.equal(
        serviceMock.mock.callCount(),
        0
    );
});

// Test 5
test("Un identifiant cible absent retourne 400", async () => {

    const { req, res, next } = creerContexte();

    delete req.params.id;

    const {
        deleteUser,
        serviceMock
    } = simulerService();

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 400);

    assert.equal(
        serviceMock.mock.callCount(),
        0
    );
});


// ==========================================
// GESTION DES REFUS DU SERVICE
// ==========================================

// Test 6
test("Le refus de supprimer son propre compte retourne 409", async () => {

    const { req, res, next } = creerContexte();

    req.params.id = REQUESTER_ID;

    const { deleteUser } = simulerService({

        status: 409,
        error: "Vous ne pouvez pas supprimer votre propre compte"
    });

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Vous ne pouvez pas supprimer votre propre compte"
    });
});

// Test 7
test("Un demandeur supprime retourne 401", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 401,
        error: "Session invalide. Veuillez vous reconnecter."
    });

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 401);

    assert.deepEqual(res.body, {
        error: "Session invalide. Veuillez vous reconnecter."
    });
});

// Test 8
test("Un utilisateur introuvable retourne 404", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 404,
        error: "Utilisateur introuvable"
    });

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 404);

    assert.deepEqual(res.body, {
        error: "Utilisateur introuvable"
    });
});

// Test 9
test("La protection du dernier compte retourne 409", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 409,
        error: "Impossible de supprimer le dernier compte utilisateur"
    });

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 409);

    assert.deepEqual(res.body, {
        error: "Impossible de supprimer le dernier compte utilisateur"
    });
});


// ==========================================
// SUPPRESSION REUSSIE
// ==========================================

// Test 10
test("Une suppression reussie retourne 200", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 200,
        message: "Utilisateur supprimé avec succès"
    });

    await deleteUser(req, res, next);

    assert.equal(res.statusCode, 200);

    assert.deepEqual(res.body, {
        message: "Utilisateur supprimé avec succès"
    });

    assert.equal(
        next.mock.callCount(),
        0
    );
});

// Test 11
test("Le controleur transmet les bons identifiants au service", async () => {

    const { req, res, next } = creerContexte();

    const {
        deleteUser,
        serviceMock
    } = simulerService({

        status: 200,
        message: "Utilisateur supprimé avec succès"
    });

    await deleteUser(req, res, next);

    assert.equal(
        serviceMock.mock.callCount(),
        1
    );

    assert.deepEqual(

        serviceMock.mock.calls[0].arguments,

        [
            TARGET_ID,
            REQUESTER_ID
        ]
    );
});


// ==========================================
// SECURITE ET GESTION DES ERREURS
// ==========================================

// Test 12
test("La reponse interdit la mise en cache", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 200,
        message: "Utilisateur supprimé avec succès"
    });

    await deleteUser(req, res, next);

    assert.equal(
        res.headers["Cache-Control"],
        "no-store"
    );
});

// Test 13
test("Une erreur inattendue est transmise au middleware", async () => {

    const { req, res, next } = creerContexte();

    const erreur = new Error(
        "Erreur MongoDB simulee"
    );

    const { deleteUser } = simulerService(
        null,
        erreur
    );

    await deleteUser(req, res, next);

    assert.equal(
        next.mock.callCount(),
        1
    );

    assert.equal(
        next.mock.calls[0].arguments[0],
        erreur
    );

    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
});

// Test 14
test("La reponse ne contient aucune donnee confidentielle", async () => {

    const { req, res, next } = creerContexte();

    const { deleteUser } = simulerService({

        status: 200,
        message: "Utilisateur supprimé avec succès",

        password: "hash-fictif",
        tokenVersion: 5,
        token: "jeton-fictif",
        email: "test@example.com"
    });

    await deleteUser(req, res, next);

    assert.deepEqual(res.body, {
        message: "Utilisateur supprimé avec succès"
    });

    assert.equal(res.body.password, undefined);
    assert.equal(res.body.tokenVersion, undefined);
    assert.equal(res.body.token, undefined);
    assert.equal(res.body.email, undefined);
});