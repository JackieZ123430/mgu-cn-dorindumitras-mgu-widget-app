'use strict';
// A target's durable key is the package identity and named entry point.
// UIDs, install directories, versions and RHMI UUIDs are resolved afresh.
var ID = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function error(code) { var e = new Error(code); e.code = code; return e; }
function selection(value) {
    if (!value || typeof value.appId !== 'string' || !ID.test(value.appId) || typeof value.entryName !== 'string' ||
        !value.entryName.length || value.entryName.length > 128 || /[\x00-\x1f\x7f]/.test(value.entryName)) {
        throw error('INVALID_SELECTION');
    }
    return {appId:value.appId, entryName:value.entryName};
}
// Input must come from a registry/manifest adapter, never app directory guessing.
function resolve(installed, value, ownId) {
    var key = selection(value);
    if (key.appId === ownId) throw error('SELF_TARGET');
    var apps = installed.filter(function (app) { return app.appId === key.appId; });
    if (!apps.length) throw error('APP_MISSING');
    if (apps.length !== 1) throw error('APP_AMBIGUOUS');
    var app = apps[0];
    if (!Array.isArray(app.entries)) throw error('ENTRY_MISSING');
    var entries = app.entries.filter(function (entry) { return entry.name === key.entryName; });
    if (!entries.length) throw error('ENTRY_MISSING');
    if (entries.length !== 1) throw error('ENTRY_AMBIGUOUS');
    if (typeof entries[0].uuid !== 'string' || !UUID.test(entries[0].uuid)) throw error('INVALID_ENTRY_UUID');
    if (typeof app.applicationUuid !== 'string' || !UUID.test(app.applicationUuid)) throw error('INVALID_APPLICATION_UUID');
    return {appId:key.appId,entryName:key.entryName,entryUuid:entries[0].uuid.toLowerCase(),
        applicationUuid:app.applicationUuid.toLowerCase(),title:app.title || key.appId,version:app.version || null};
}
module.exports = {selection:selection,resolve:resolve,error:error};
