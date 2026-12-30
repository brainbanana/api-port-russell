
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const Catway = require("../models/catway");

// Données valides utilisées pour les tests
const validCatway = {
    catwayNumber: 1,
    type: "short",
    catwayState: "bon état"
};

// Test 1 : création d'un catway valide
test("Un catway valide est accepté", async () => {
    const catway = new Catway(validCatway);

    await assert.doesNotReject(catway.validate());
});

// Test 2 : acceptation du type long
test("Le type long est accepté", async () => {
    const catway = new Catway({
        ...validCatway,
        type: "long"
    });

    await assert.doesNotReject(catway.validate());
});

// Test 3 : numéro obligatoire
test("Le numéro du catway est obligatoire", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayNumber: undefined
    });

    await assert.rejects(
        catway.validate(),
        /Le numéro du catway est obligatoire/
    );
});

// Test 4 : numéro égal à zéro
test("Un numéro égal à zéro est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayNumber: 0
    });

    await assert.rejects(
        catway.validate(),
        /Le numéro doit être supérieur ou égal à 1/
    );
});

// Test 5 : numéro négatif
test("Un numéro négatif est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayNumber: -5
    });

    await assert.rejects(
        catway.validate(),
        /Le numéro doit être supérieur ou égal à 1/
    );
});

// Test 6 : numéro décimal
test("Un numéro décimal est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayNumber: 2.5
    });

    await assert.rejects(
        catway.validate(),
        /Le numéro du catway doit être un entier/
    );
});

// Test 7 : type obligatoire
test("Le type du catway est obligatoire", async () => {
    const catway = new Catway({
        ...validCatway,
        type: undefined
    });

    await assert.rejects(
        catway.validate(),
        /Le type du catway est obligatoire/
    );
});

// Test 8 : type invalide
test("Un type différent de long ou short est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        type: "medium"
    });

    await assert.rejects(
        catway.validate(),
        /Le type doit être long ou short/
    );
});

// Test 9 : état obligatoire
test("L'état du catway est obligatoire", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayState: undefined
    });

    await assert.rejects(
        catway.validate(),
        /L'état du catway est obligatoire/
    );
});

// Test 10 : état vide
test("Un état vide est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayState: ""
    });

    await assert.rejects(
        catway.validate(),
        /L'état du catway est obligatoire/
    );
});

// Test 11 : état composé uniquement d'espaces
test("Un état composé uniquement d'espaces est refusé", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayState: "   "
    });

    await assert.rejects(
        catway.validate(),
        /L'état du catway est obligatoire/
    );
});

// Test 12 : suppression des espaces inutiles
test("Les espaces inutiles sont supprimés", async () => {
    const catway = new Catway({
        ...validCatway,
        catwayState: "  bon état  "
    });

    await catway.validate();

    assert.equal(catway.catwayState, "bon état");
});
