"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");

const User = require("../models/user");

// Données valides utilisées pour les tests
function creerUtilisateur(modifications = {}) {
    return new User({
        name: "David Test",
        email: "david@example.com",
        password: "MotDePasseTest123!",
        ...modifications
    });
}

// TEST 1
test("Un utilisateur valide est accepté", async () => {
    const user = creerUtilisateur();

    await assert.doesNotReject(user.validate());
});

// TEST 2
test("Le nom est obligatoire", async () => {
    const user = creerUtilisateur({ name: undefined });

    await assert.rejects(user.validate(), /nom est obligatoire/);
});

// TEST 3
test("Un nom vide est refusé", async () => {
    const user = creerUtilisateur({ name: "" });

    await assert.rejects(user.validate(), /nom est obligatoire/);
});

// TEST 4
test("Un nom trop court est refusé", async () => {
    const user = creerUtilisateur({ name: "A" });

    await assert.rejects(user.validate(), /au moins 2 caractères/);
});

// TEST 5
test("Un nom trop long est refusé", async () => {
    const user = creerUtilisateur({ name: "A".repeat(101) });

    await assert.rejects(user.validate(), /100 caractères/);
});

// TEST 6
test("L'adresse e-mail est obligatoire", async () => {
    const user = creerUtilisateur({ email: undefined });

    await assert.rejects(user.validate(), /e-mail est obligatoire/);
});

// TEST 7
test("Une adresse e-mail invalide est refusée", async () => {
    const user = creerUtilisateur({ email: "adresse-invalide" });

    await assert.rejects(user.validate(), /e-mail est invalide/);
});

// TEST 8
test("Une adresse e-mail vide est refusée", async () => {
    const user = creerUtilisateur({ email: "" });

    await assert.rejects(user.validate(), /e-mail est obligatoire/);
});

// TEST 9
test("L'adresse e-mail est convertie en minuscules", () => {
    const user = creerUtilisateur({
        email: "DAVID@EXAMPLE.COM"
    });

    assert.equal(user.email, "david@example.com");
});

// TEST 10
test("Les espaces inutiles sont supprimés", () => {
    const user = creerUtilisateur({
        name: "  David Test  ",
        email: "  david@example.com  "
    });

    assert.equal(user.name, "David Test");
    assert.equal(user.email, "david@example.com");
});

// TEST 11
test("Le mot de passe est obligatoire", async () => {
    const user = creerUtilisateur({ password: undefined });

    await assert.rejects(
        user.validate(),
        /mot de passe est obligatoire/
    );
});

// TEST 12
test("Un mot de passe vide est refusé", async () => {
    const user = creerUtilisateur({ password: "" });

    await assert.rejects(
        user.validate(),
        /mot de passe est obligatoire/
    );
});

// TEST 13
test("Un mot de passe trop court est refusé", async () => {
    const user = creerUtilisateur({ password: "Court123!" });

    await assert.rejects(
        user.validate(),
        /au moins 12 caractères/
    );
});

// TEST 14
test("Un mot de passe dépassant 72 octets est refusé", async () => {
    const user = creerUtilisateur({
        password: "A".repeat(73)
    });

    await assert.rejects(user.validate(), /72 octets/);
});

// TEST 15
test("La limite de 72 octets respecte les caractères Unicode", async () => {
    const user = creerUtilisateur({
        password: "é".repeat(37)
    });

    await assert.rejects(user.validate(), /72 octets/);
});

// TEST 16
test("Un mot de passe de 72 octets est accepté", async () => {
    const user = creerUtilisateur({
        password: "A".repeat(72)
    });

    await assert.doesNotReject(user.validate());
});

// TEST 17
test("Le mot de passe est exclu des requêtes par défaut", () => {
    assert.equal(
        User.schema.path("password").options.select,
        false
    );
});

// TEST 18
test("Le mot de passe est absent de la réponse JSON", () => {
    const user = creerUtilisateur();
    const resultat = user.toJSON();

    assert.equal(
        Object.hasOwn(resultat, "password"),
        false
    );
});

// TEST 19
test("L'adresse e-mail possède une contrainte unique", () => {
    assert.equal(
        User.schema.path("email").options.unique,
        true
    );
});

// TEST 20
test("Un mot de passe valide est reconnu", async () => {
    const motDePasse = "MotDePasseTest123!";
    const hash = await bcrypt.hash(motDePasse, 12);

    const user = creerUtilisateur({
        password: hash
    });

    const resultat = await user.comparePassword(motDePasse);

    assert.equal(resultat, true);
});

// TEST 21
test("Un mot de passe incorrect est refusé", async () => {
    const hash = await bcrypt.hash("MotDePasseTest123!", 12);

    const user = creerUtilisateur({
        password: hash
    });

    const resultat = await user.comparePassword("Incorrect");

    assert.equal(resultat, false);
});