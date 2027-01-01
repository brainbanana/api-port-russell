"use strict";

const assert = require("node:assert/strict");

const {
    randomBytes,
    randomUUID
} = require("node:crypto");

const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcrypt");

const User = require("../models/user");

const {
    verifyToken
} = require("../services/jwt");


// ==========================================
// CONFIGURATION DU TEST
// ==========================================

const TEST_DATABASE = "port_russell_test";

const TEST_USERNAME = "port_russell_test_app";

const ORIGIN = "http://localhost:3000";

const EMAIL = `jwt-${randomUUID()}@example.test`;

const OLD_PASSWORD = randomBytes(24).toString("hex");

const NEW_PASSWORD = randomBytes(24).toString("hex");

let createdUserId = null;

let cleanupAllowed = false;

let checksPassed = 0;


// ==========================================
// AFFICHAGE DES VERIFICATIONS
// ==========================================

function success(message) {

    checksPassed++;

    console.log(`[OK ${checksPassed}] ${message}`);
}


// ==========================================
// PROTECTION DE L'ENVIRONNEMENT
// ==========================================

function validateEnvironment() {

    assert.equal(

        process.env.NODE_ENV,

        "test",

        "NODE_ENV doit etre egal a test"
    );

    const uri = process.env.MONGODB_TEST_URI;

    assert.ok(

        uri,

        "MONGODB_TEST_URI est manquante"
    );

    const parsedUri = new URL(uri);

    assert.equal(

        parsedUri.protocol,

        "mongodb+srv:"
    );

    assert.equal(

        parsedUri.username,

        TEST_USERNAME,

        "Utilisateur MongoDB de test incorrect"
    );

    assert.equal(

        parsedUri.pathname,

        `/${TEST_DATABASE}`,

        "La base principale ne doit jamais etre utilisee"
    );

    return uri;
}


// ==========================================
// AUTHENTIFICATION HTTP
// ==========================================

async function login(app, password) {

    return request(app)
        .post("/api/token")
        .send({

            email: EMAIL,

            password
        });
}


// ==========================================
// CONSULTATION HTTP AUTHENTIFIEE
// ==========================================

async function getUsers(app, token) {

    return request(app)
        .get("/users")
        .set("Authorization", `Bearer ${token}`);
}


// ==========================================
// MODIFICATION HTTP AUTHENTIFIEE
// ==========================================

async function updateUser(app, token, data) {

    return request(app)
        .put(`/users/${createdUserId}`)
        .set("Authorization", `Bearer ${token}`)
        .send(data);
}


// ==========================================
// SCENARIO PRINCIPAL
// ==========================================

async function runTests() {

    try {

        // ----------------------------------
        // 1 - Validation de l'environnement
        // ----------------------------------

        const uri = validateEnvironment();

        process.env.JWT_SECRET =
            randomBytes(64).toString("hex");

        process.env.JWT_EXPIRES_IN = "1h";

        process.env.APP_ORIGIN = ORIGIN;

        success("Configuration de test valide");


        // ----------------------------------
        // 2 - Connexion a MongoDB
        // ----------------------------------

        await mongoose.connect(uri, {

            serverSelectionTimeoutMS: 10000,

            autoCreate: false,

            autoIndex: false
        });

        assert.equal(

            mongoose.connection.name,

            TEST_DATABASE
        );

        assert.equal(

            await User.countDocuments(),

            0,

            "La collection users de test doit etre vide"
        );

        cleanupAllowed = true;

        await User.createCollection();

        await User.createIndexes();

        const app = require("../server");

        success("Connexion a la base isolee confirmee");


        // ----------------------------------
        // 3 - Creation du compte fictif
        // ----------------------------------

        const user = new User({

            name: "Utilisateur JWT Test",

            email: EMAIL,

            password: OLD_PASSWORD
        });

        createdUserId = user._id.toString();

        await user.save();

        assert.equal(user.tokenVersion, 0);

        assert.equal(

            await User.countDocuments(),

            1
        );

        success("Utilisateur fictif cree avec tokenVersion 0");


        // ----------------------------------
        // 4 - Authentification initiale
        // ----------------------------------

        const firstLogin = await login(

            app,

            OLD_PASSWORD
        );

        assert.equal(firstLogin.status, 200);

        const tokenA = firstLogin.body.access_token;

        assert.equal(typeof tokenA, "string");

        const payloadA = verifyToken(tokenA);

        assert.equal(payloadA.sub, createdUserId);

        assert.equal(payloadA.tokenVersion, 0);

        success("Authentification initiale et JWT A valides");


        // ----------------------------------
        // 5 - Acces avec le JWT initial
        // ----------------------------------

        const firstAccess = await getUsers(

            app,

            tokenA
        );

        assert.equal(firstAccess.status, 200);

        assert.equal(firstAccess.body.length, 1);

        assert.equal(

            firstAccess.body[0].id,

            createdUserId
        );

        success("JWT A accepte sur GET /users");


        // ----------------------------------
        // 6 - Modification simple du profil
        // ----------------------------------

        const profileUpdate = await updateUser(

            app,

            tokenA,

            {
                name: "Utilisateur JWT Modifie",

                email: EMAIL
            }
        );

        assert.equal(profileUpdate.status, 200);

        assert.equal(

            profileUpdate.body.name,

            "Utilisateur JWT Modifie"
        );

        const unchangedUser = await User
            .findById(createdUserId)
            .select("+password +tokenVersion");

        assert.ok(unchangedUser);

        assert.equal(unchangedUser.tokenVersion, 0);

        assert.equal(

            await bcrypt.compare(

                OLD_PASSWORD,

                unchangedUser.password
            ),

            true
        );

        const accessAfterProfileUpdate =
            await getUsers(app, tokenA);

        assert.equal(

            accessAfterProfileUpdate.status,

            200
        );

        success("Modification du profil sans revocation du JWT");


        // ----------------------------------
        // 7 - Changement du mot de passe
        // ----------------------------------

        const passwordUpdate = await updateUser(

            app,

            tokenA,

            {
                name: "Utilisateur JWT Modifie",

                email: EMAIL,

                password: NEW_PASSWORD
            }
        );

        assert.equal(passwordUpdate.status, 200);

        assert.equal(

            passwordUpdate.body.password,

            undefined
        );

        assert.equal(

            passwordUpdate.body.tokenVersion,

            undefined
        );

        success("Changement du mot de passe par HTTP reussi");


        // ----------------------------------
        // 8 - Verification dans MongoDB
        // ----------------------------------

        const updatedUser = await User
            .findById(createdUserId)
            .select("+password +tokenVersion");

        assert.ok(updatedUser);

        assert.equal(updatedUser.tokenVersion, 1);

        assert.notEqual(

            updatedUser.password,

            unchangedUser.password
        );

        assert.notEqual(

            updatedUser.password,

            NEW_PASSWORD
        );

        assert.equal(

            await bcrypt.compare(

                NEW_PASSWORD,

                updatedUser.password
            ),

            true
        );

        assert.equal(

            await bcrypt.compare(

                OLD_PASSWORD,

                updatedUser.password
            ),

            false
        );

        success("Nouveau hash et tokenVersion 1 enregistres dans MongoDB");


        // ----------------------------------
        // 9 - Revocation du JWT initial
        // ----------------------------------

        // Le JWT reste signe correctement
        // et sa date d'expiration est valide.

        assert.equal(

            verifyToken(tokenA).tokenVersion,

            0
        );

        const revokedAccess = await getUsers(

            app,

            tokenA
        );

        assert.equal(revokedAccess.status, 401);

        assert.equal(

            revokedAccess.body.error,

            "Session invalide. Veuillez vous reconnecter."
        );

        success("Ancien JWT revoque avant son expiration");


        // ----------------------------------
        // 10 - Ancien JWT dans un cookie
        // ----------------------------------

        const revokedCookie = await request(app)
            .get("/users")
            .set("Cookie", `token=${tokenA}`);

        assert.equal(revokedCookie.status, 401);

        success("Ancien JWT egalement refuse dans un cookie");


        // ----------------------------------
        // 11 - Ancien mot de passe refuse
        // ----------------------------------

        const rejectedLogin = await login(

            app,

            OLD_PASSWORD
        );

        assert.equal(rejectedLogin.status, 401);

        assert.equal(

            rejectedLogin.body.error,

            "Identifiants incorrects"
        );

        assert.equal(

            rejectedLogin.body.access_token,

            undefined
        );

        success("Ancien mot de passe refuse");


        // ----------------------------------
        // 12 - Nouvelle authentification
        // ----------------------------------

        const secondLogin = await login(

            app,

            NEW_PASSWORD
        );

        assert.equal(secondLogin.status, 200);

        const tokenB = secondLogin.body.access_token;

        assert.equal(typeof tokenB, "string");

        assert.notEqual(tokenA, tokenB);

        const payloadB = verifyToken(tokenB);

        assert.equal(payloadB.sub, createdUserId);

        assert.equal(payloadB.tokenVersion, 1);

        success("Nouveau JWT B genere avec tokenVersion 1");


        // ----------------------------------
        // 13 - Acces avec le nouveau JWT
        // ----------------------------------

        const finalAccess = await getUsers(

            app,

            tokenB
        );

        assert.equal(finalAccess.status, 200);

        assert.equal(finalAccess.body.length, 1);

        assert.equal(

            finalAccess.body[0].id,

            createdUserId
        );

        assert.equal(

            finalAccess.body[0].password,

            undefined
        );

        assert.equal(

            finalAccess.body[0].tokenVersion,

            undefined
        );

        success("Nouveau JWT B accepte sur GET /users");


        // ----------------------------------
        // 14 - Ancien JWT toujours revoque
        // ----------------------------------

        const finalRejectedAccess = await getUsers(

            app,

            tokenA
        );

        assert.equal(

            finalRejectedAccess.status,

            401
        );

        success("Ancien JWT toujours revoque apres reconnexion");

    } finally {

        // ==================================
        // NETTOYAGE SECURISE
        // ==================================

        try {

            if (

                cleanupAllowed &&

                mongoose.connection.readyState === 1 &&

                mongoose.connection.name === TEST_DATABASE

            ) {

                if (createdUserId) {

                    await User.deleteOne({

                        _id: createdUserId
                    });
                }

                assert.equal(

                    await User.countDocuments(),

                    0,

                    "La collection users de test doit etre vide"
                );

                success("Donnees fictives nettoyees");
            }

        } finally {

            await mongoose.disconnect();

            console.log("Connexion MongoDB fermee.");
        }
    }

    console.log("");

    console.log(
        `${checksPassed} verifications reussies.`
    );

    console.log(
        "Scenario de revocation JWT valide."
    );
}


// ==========================================
// EXECUTION DU SCRIPT
// ==========================================

runTests().catch((error) => {

    console.error("");

    console.error("ECHEC DU TEST DE REVOCATION JWT");

    console.error("Type :", error.name);

    if (error.code !== undefined) {

        console.error("Code :", error.code);
    }

    if (error instanceof assert.AssertionError) {

        console.error("Verification :", error.message);
    }

    process.exitCode = 1;
});