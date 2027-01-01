"use strict";

const {
    test,
    afterEach,
    mock
} = require("node:test");

const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const User = require("../models/user");


// ==========================================
// DONNEES FICTIVES
// ==========================================

const USER_ID = "507f1f77bcf86cd799439011";

const OLD_PASSWORD = "AncienMotDePasse123!";
const NEW_PASSWORD = "NouveauMotDePasse456!";


// ==========================================
// FONCTIONS UTILITAIRES
// ==========================================

function creerUtilisateur(modifications = {}) {

    return new User({

        name: "Utilisateur fictif",
        email: "test@example.com",
        password: OLD_PASSWORD,

        ...modifications
    });
}

// Simulation d'un utilisateur deja enregistre
async function creerUtilisateurExistant(version = 0) {

    const hash = await bcrypt.hash(
        OLD_PASSWORD,
        12
    );

    return User.hydrate({

        _id: new mongoose.Types.ObjectId(USER_ID),

        name: "Utilisateur fictif",
        email: "test@example.com",
        password: hash,
        tokenVersion: version,
        __v: 0
    });
}

// Simulation des operations MongoDB
function simulerEnregistrement() {

    const insertion = mock.method(

        User.collection,

        "insertOne",

        async function (document) {

            return {
                acknowledged: true,
                insertedId: document._id
            };
        }
    );

    const modification = mock.method(

        User.collection,

        "updateOne",

        async function () {

            return {
                acknowledged: true,
                matchedCount: 1,
                modifiedCount: 1
            };
        }
    );

    return {
        insertion,
        modification
    };
}

afterEach(() => {

    mock.restoreAll();
});


// ==========================================
// VALIDATION DE TOKENVERSION
// ==========================================

// Test 1
test("Un nouvel utilisateur possede la version 0", async () => {

    const user = creerUtilisateur();

    assert.equal(user.tokenVersion, 0);

    await assert.doesNotReject(
        () => user.validate()
    );
});

// Test 2
test("Une version positive est acceptee", async () => {

    const user = creerUtilisateur({
        tokenVersion: 5
    });

    assert.equal(user.tokenVersion, 5);

    await assert.doesNotReject(
        () => user.validate()
    );
});

// Test 3
test("Une version negative est refusee", async () => {

    const user = creerUtilisateur({
        tokenVersion: -1
    });

    await assert.rejects(

        () => user.validate(),

        (erreur) => {

            assert.ok(erreur.errors.tokenVersion);

            return true;
        }
    );
});

// Test 4
test("Une version decimale est refusee", async () => {

    const user = creerUtilisateur({
        tokenVersion: 1.5
    });

    await assert.rejects(

        () => user.validate(),

        (erreur) => {

            assert.ok(erreur.errors.tokenVersion);

            return true;
        }
    );
});

// Test 5
test("Une version null est refusee", async () => {

    const user = creerUtilisateur({
        tokenVersion: null
    });

    await assert.rejects(

        () => user.validate(),

        (erreur) => {

            assert.ok(erreur.errors.tokenVersion);

            return true;
        }
    );
});

// Test 6
test("Une version numerique non sure est refusee", async () => {

    const user = creerUtilisateur({

        tokenVersion:
            Number.MAX_SAFE_INTEGER + 1
    });

    await assert.rejects(

        () => user.validate(),

        (erreur) => {

            assert.ok(erreur.errors.tokenVersion);

            return true;
        }
    );
});


// ==========================================
// CONFIDENTIALITE
// ==========================================

// Test 7
test("tokenVersion est exclu des recherches par defaut", () => {

    const champ = User.schema.path(
        "tokenVersion"
    );

    assert.equal(champ.options.select, false);
});

// Test 8
test("tokenVersion est exclu de la serialisation JSON", () => {

    const user = creerUtilisateur({
        tokenVersion: 3
    });

    const resultat = user.toJSON();

    assert.equal(resultat.tokenVersion, undefined);
    assert.equal(resultat.password, undefined);

    assert.equal(
        resultat.name,
        "Utilisateur fictif"
    );
});


// ==========================================
// CREATION D'UN UTILISATEUR
// ==========================================

// Test 9
test("Le mot de passe est hache lors de la creation", async () => {

    const { insertion } =
        simulerEnregistrement();

    const user = creerUtilisateur();

    await user.save();

    assert.notEqual(
        user.password,
        OLD_PASSWORD
    );

    assert.equal(
        await bcrypt.compare(
            OLD_PASSWORD,
            user.password
        ),
        true
    );

    assert.equal(
        insertion.mock.callCount(),
        1
    );
});

// Test 10
test("La version reste a 0 lors de la creation", async () => {

    const { insertion } =
        simulerEnregistrement();

    const user = creerUtilisateur();

    await user.save();

    assert.equal(user.tokenVersion, 0);

    const document =
        insertion.mock.calls[0].arguments[0];

    assert.equal(document.tokenVersion, 0);
});


// ==========================================
// MODIFICATION DES INFORMATIONS
// ==========================================

// Test 11
test("Modifier le nom ne change pas la version", async () => {

    const { modification } =
        simulerEnregistrement();

    const user =
        await creerUtilisateurExistant(3);

    const ancienHash = user.password;

    user.name = "Nouveau nom";

    await user.save();

    assert.equal(user.tokenVersion, 3);
    assert.equal(user.password, ancienHash);

    const operation =
        modification.mock.calls[0].arguments[1];

    assert.equal(
        operation.$inc?.tokenVersion,
        undefined
    );

    assert.equal(
        operation.$set?.tokenVersion,
        undefined
    );
});

// Test 12
test("Modifier l'email ne change pas la version", async () => {

    const { modification } =
        simulerEnregistrement();

    const user =
        await creerUtilisateurExistant(3);

    const ancienHash = user.password;

    user.email = "nouveau@example.com";

    await user.save();

    assert.equal(user.tokenVersion, 3);
    assert.equal(user.password, ancienHash);

    const operation =
        modification.mock.calls[0].arguments[1];

    assert.equal(
        operation.$inc?.tokenVersion,
        undefined
    );

    assert.equal(
        operation.$set?.tokenVersion,
        undefined
    );
});


// ==========================================
// MODIFICATION DU MOT DE PASSE
// ==========================================

// Test 13
test("Modifier le mot de passe incremente la version", async () => {

    simulerEnregistrement();

    const user =
        await creerUtilisateurExistant(3);

    user.password = NEW_PASSWORD;

    await user.save();

    assert.equal(user.tokenVersion, 4);
});

// Test 14
test("Le nouveau mot de passe est reconnu", async () => {

    simulerEnregistrement();

    const user =
        await creerUtilisateurExistant();

    user.password = NEW_PASSWORD;

    await user.save();

    assert.equal(

        await user.comparePassword(
            NEW_PASSWORD
        ),

        true
    );
});

// Test 15
test("L'ancien mot de passe n'est plus reconnu", async () => {

    simulerEnregistrement();

    const user =
        await creerUtilisateurExistant();

    user.password = NEW_PASSWORD;

    await user.save();

    assert.equal(

        await user.comparePassword(
            OLD_PASSWORD
        ),

        false
    );
});


// ==========================================
// INCREMENTATION ATOMIQUE
// ==========================================

// Test 16
test("Le changement de mot de passe genere une operation atomique", async () => {

    const { modification } =
        simulerEnregistrement();

    const user =
        await creerUtilisateurExistant(3);

    user.password = NEW_PASSWORD;

    await user.save();

    assert.equal(
        modification.mock.callCount(),
        1
    );

    const operation =
        modification.mock.calls[0].arguments[1];

    // Verification de l'incrementation atomique
    assert.equal(
        operation.$inc.tokenVersion,
        1
    );

    // La version ne doit pas etre remplacee
    assert.equal(
        operation.$set?.tokenVersion,
        undefined
    );

    // Le nouveau hash doit etre enregistre
    // dans la meme operation
    assert.equal(
        operation.$set.password,
        user.password
    );

    assert.notEqual(
        operation.$set.password,
        NEW_PASSWORD
    );

    assert.equal(

        await bcrypt.compare(
            NEW_PASSWORD,
            operation.$set.password
        ),

        true
    );
});