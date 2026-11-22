'use strict';
var assert=require('assert'),Canvas=require('../kit/runtime/canvas').Canvas,png=require('../apps/dorin_mguhome/png');
async function main(){
    var cv=new Canvas(2,2).clear('#123456'),decoded=await png.decode(cv.png().toString('base64'));
    assert.strictEqual(decoded.w,2);assert.deepStrictEqual(Array.from(decoded.data.slice(0,4)),[18,52,86,255]);
    await assert.rejects(png.decode('not-png'),/PNG_HEADER/);
    var huge=Buffer.from(cv.png());huge.writeUInt32BE(10000,16);await assert.rejects(png.decode(huge.toString('base64')),/PNG_FORMAT/);
    var dishonest=new Canvas(128,128).clear('#123456').png();dishonest.writeUInt32BE(1,16);dishonest.writeUInt32BE(1,20);
    await assert.rejects(png.decode(dishonest.toString('base64')),/PNG_LIMIT/);
    console.log('PASS: own PNG icon pixels, size bounds and bounded asynchronous inflation');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
