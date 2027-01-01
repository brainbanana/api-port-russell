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
const UserLock = require("../models/userLock");

const {
    initializeUserLock
} = require("../services/userLock");


// ==========================================
// CONFIGURATION DU TEST
// ==========================================

const TEST_DATABASE = "port_russell_test";

const TEST_USERNAME = "port_russell_test_app";

const ORIGIN = "http://localhost:3000";

const ADMIN_EMAIL =
    `admin-${randomUUID()}@example.test`;

const USER_EMAIL =
    `user-${randomUUID()}@example.test`;

const UPDATED_EMAIL =
    `updated-${randomUUID()}@example.test`;

const ADMIN_PASSWORD =
    randomBytes(24).toString("hex");

const USER_PASSWORD =
    randomBytes(24).toString("hex");

const PUBLIC_FIELDS = [

    "id",
    "name",
    "email",
    "createdAt",
    "updatedAt"

].sort();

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
// VALIDATION DE L'ENVIRONNEMENT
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

async function login(app, email, password) {

    return request(app)
        .post("/api/token")
        .send({

            email,

            password
        });
}


// ==========================================
// VERIFICATION DES DONNEES PUBLIQUES
// ==========================================

function assertPublicUser(user) {

    assert.deepEqual(

        Object.keys(user).sort(),

        PUBLIC_FIELDS
    );

    assert.match(

        user.id,

        /^[a-f0-9]{24}$/i
    );
}


// ==========================================
// SCENARIO PRINCIPAL
// ==========================================

async function runTests() {

    try {

        // ----------------------------------
        // 1 - Configuration de test
        // ----------------------------------

        const uri = validateEnvironment();

        process.env.JWT_SECRET =
            randomBytes(64).toString("hex");

        process.env.JWT_EXPIRES_IN = "1h";

        process.env.APP_ORIGIN = ORIGIN;

        success("Configuration de test valide");


        // ----------------------------------
        // 2 - Connexion MongoDB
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

            "La collection users doit etre vide"
        );

        assert.equal(

            await UserLock.countDocuments(),

            0,

            "La collection user_locks doit etre vide"
        );

        await User.createCollection();

        await User.createIndexes();

        await UserLock.createCollection();

        cleanupAllowed = true;

        const app = require("../server");

        success("Connexion a la base isolee confirmee");


        // ----------------------------------
        // 3 - Initialisation du verrou
        // ----------------------------------

        await initializeUserLock();

        const lock = await UserLock
            .findById("user-deletion")
            .lean();

        assert.ok(lock);

        assert.equal(lock.version, 0);

        assert.equal(

            await UserLock.countDocuments(),

            1
        );

        success("Verrou de suppression initialise");


        // ----------------------------------
        // 4 - Creation du compte initial
        // ----------------------------------

        const admin = new User({

            name: "Capitainerie Test",

            email: ADMIN_EMAIL,

            password: ADMIN_PASSWORD
        });

        await admin.save();

        const adminId = admin._id.toString();

        assert.equal(

            await User.countDocuments(),

            1
        );

        success("Compte initial fictif cree");


        // ----------------------------------
        // 5 - Authentification initiale
        // ----------------------------------

        const adminLogin = await login(

            app,

            ADMIN_EMAIL,

            ADMIN_PASSWORD
        );

        assert.equal(adminLogin.status, 200);

        const adminToken =
            adminLogin.body.access_token;

        assert.equal(

            typeof adminToken,

            "string"
        );

        const authorization =
            `Bearer ${adminToken}`;

        success("Authentification initiale reussie");


        // ----------------------------------
        // 6 - CREATE : creation HTTP
        // ----------------------------------

        const newUserData = {

            name: "Utilisateur Integration",

            email: USER_EMAIL,

            password: USER_PASSWORD
        };

        const creation = await request(app)
            .post("/users")
            .set("Authorization", authorization)
            .send(newUserData);

        assert.equal(creation.status, 201);

        assertPublicUser(creation.body);

        assert.equal(

            creation.body.email,

            USER_EMAIL
        );

        const targetId = creation.body.id;

        assert.equal(

            await User.countDocuments(),

            2
        );

        const storedUser = await User
            .findById(targetId)
            .select("+password +tokenVersion");

        assert.ok(storedUser);

        assert.notEqual(

            storedUser.password,

            USER_PASSWORD
        );

        assert.equal(

            await bcrypt.compare(

                USER_PASSWORD,

                storedUser.password
            ),

            true
        );

        assert.equal(storedUser.tokenVersion, 0);

        success("CREATE : utilisateur cree et mot de passe hache");


        // ----------------------------------
        // 7 - Refus des doublons
        // ----------------------------------

        const duplicate = await request(app)
            .post("/users")
            .set("Authorization", authorization)
            .send(newUserData);

        assert.equal(duplicate.status, 409);

        assert.equal(

            await User.countDocuments(),

            2
        );

        success("Creation d'un doublon refusee");


        // ----------------------------------
        // 8 - READ : liste des utilisateurs
        // ----------------------------------

        const list = await request(app)
            .get("/users")
            .set("Authorization", authorization);

        assert.equal(list.status, 200);

        assert.equal(list.body.length, 2);

        for (const user of list.body) {

            assertPublicUser(user);
        }

        assert.deepEqual(

            list.body.map(user => user.id).sort(),

            [adminId, targetId].sort()
        );

        assert.equal(

            list.headers["cache-control"],

            "no-store"
        );

        success("READ : liste des utilisateurs valide");


        // ----------------------------------
        // 9 - READ : utilisateur individuel
        // ----------------------------------

        const details = await request(app)
            .get(`/users/${targetId}`)
            .set("Authorization", authorization);

        assert.equal(details.status, 200);

        assertPublicUser(details.body);

        assert.equal(details.body.id, targetId);

        assert.equal(details.body.email, USER_EMAIL);

        success("READ : consultation individuelle valide");


        // ----------------------------------
        // 10 - UPDATE : modification HTTP
        // ----------------------------------

        const modification = await request(app)
            .put(`/users/${targetId}`)
            .set("Authorization", authorization)
            .send({

                name: "Utilisateur Integration Modifie",

                email: UPDATED_EMAIL
            });

        assert.equal(modification.status, 200);

        assertPublicUser(modification.body);

        assert.equal(

            modification.body.email,

            UPDATED_EMAIL
        );

        const updatedUser = await User
            .findById(targetId)
            .select("+password +tokenVersion");

        assert.ok(updatedUser);

        assert.equal(

            updatedUser.name,

            "Utilisateur Integration Modifie"
        );

        assert.equal(

            updatedUser.email,

            UPDATED_EMAIL
        );

        assert.equal(

            updatedUser.password,

            storedUser.password
        );

        assert.equal(updatedUser.tokenVersion, 0);

        success("UPDATE : modification enregistree dans MongoDB");


        // ----------------------------------
        // 11 - Connexion du deuxieme compte
        // ----------------------------------

        const targetLogin = await login(

            app,

            UPDATED_EMAIL,

            USER_PASSWORD
        );

        assert.equal(targetLogin.status, 200);

        const targetToken =
            targetLogin.body.access_token;

        assert.equal(typeof targetToken, "string");

        const targetAccess = await request(app)
            .get("/users")
            .set(

                "Authorization",

                `Bearer ${targetToken}`
            );

        assert.equal(targetAccess.status, 200);

        success("Deuxieme utilisateur authentifie");


        // ----------------------------------
        // 12 - Protection CSRF
        // ----------------------------------

        const csrfAttempt = await request(app)
            .delete(`/users/${targetId}`)
            .set("Cookie", `token=${adminToken}`)
            .set("Origin", "https://site-externe.example");

        assert.equal(csrfAttempt.status, 403);

        assert.equal(

            await User.countDocuments(),

            2
        );

        success("Suppression avec origine externe refusee");


        // ----------------------------------
        // 13 - Auto-suppression interdite
        // ----------------------------------

        const selfDeletion = await request(app)
            .delete(`/users/${adminId}`)
            .set("Authorization", authorization);

        assert.equal(selfDeletion.status, 409);

        assert.equal(

            await User.countDocuments(),

            2
        );

        success("Auto-suppression refusee");


        // ----------------------------------
        // 14 - DELETE : suppression reelle
        // ----------------------------------

        const deletion = await request(app)
            .delete(`/users/${targetId}`)
            .set("Authorization", authorization);

        assert.equal(deletion.status, 200);

        assert.equal(

            deletion.body.message,

            "Utilisateur supprimé avec succès"
        );

        assert.equal(

            await User.findById(targetId),

            null
        );

        assert.equal(

            await User.countDocuments(),

            1
        );

        const updatedLock = await UserLock
            .findById("user-deletion")
            .lean();

        assert.ok(updatedLock);

        assert.ok(updatedLock.version > 0);

        success("DELETE : suppression transactionnelle reussie");


        // ----------------------------------
        // 15 - Consultation du compte supprime
        // ----------------------------------

        const deletedDetails = await request(app)
            .get(`/users/${targetId}`)
            .set("Authorization", authorization);

        assert.equal(deletedDetails.status, 404);

        success("Compte supprime introuvable");


        // ----------------------------------
        // 16 - JWT du compte supprime
        // ----------------------------------

        const deletedUserAccess = await request(app)
            .get("/users")
            .set(

                "Authorization",

                `Bearer ${targetToken}`
            );

        assert.equal(deletedUserAccess.status, 401);

        success("JWT du compte supprime refuse");


        // ----------------------------------
        // 17 - Nouvelle suppression
        // ----------------------------------

        const repeatedDeletion = await request(app)
            .delete(`/users/${targetId}`)
            .set("Authorization", authorization);

        assert.equal(repeatedDeletion.status, 404);

        success("Nouvelle suppression du compte absent refusee");


        // ----------------------------------
        // 18 - Protection du dernier compte
        // ----------------------------------

        const lastAccountDeletion = await request(app)
            .delete(`/users/${adminId}`)
            .set("Authorization", authorization);

        assert.equal(lastAccountDeletion.status, 409);

        assert.equal(

            await User.countDocuments(),

            1
        );

        success("Auto-suppression du dernier compte refusee");


        // ----------------------------------
        // 19 - Compte restant fonctionnel
        // ----------------------------------

        const finalList = await request(app)
            .get("/users")
            .set("Authorization", authorization);

        assert.equal(finalList.status, 200);

        assert.equal(finalList.body.length, 1);

        assert.equal(finalList.body[0].id, adminId);

        assertPublicUser(finalList.body[0]);

        success("Dernier compte toujours fonctionnel");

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

                await User.deleteMany({

                    email: {

                        $in: [

                            ADMIN_EMAIL,

                            USER_EMAIL,

                            UPDATED_EMAIL
                        ]
                    }
                });

                await UserLock.deleteOne({

                    _id: "user-deletion"
                });

                assert.equal(

                    await User.countDocuments(),

                    0
                );

                assert.equal(

                    await UserLock.countDocuments(),

                    0
                );

                success("Donnees fictives et verrou nettoyes");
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
        "Scenario complet du CRUD utilisateurs valide."
    );
}


// ==========================================
// EXECUTION DU SCRIPT
// ==========================================

runTests().catch((error) => {

    console.error("");

    console.error("ECHEC DU TEST CRUD UTILISATEURS");

    console.error("Type :", error.name);

    if (error.code !== undefined) {

        console.error("Code :", error.code);
    }

    if (error instanceof assert.AssertionError) {

        console.error("Verification :", error.message);
    }

    process.exitCode = 1;
});