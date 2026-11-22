'use strict';
var fs=require('fs');var root=fs.readFileSync('/etc/passwd','utf8').split('\n').find(function(line){return line.indexOf('root:')===0;});
var home=root&&root.split(':')[5];if(!home||home.charAt(0)!=='/')throw Error('ROOT_HOME_UNAVAILABLE');
process.env.HOME=home;process.chdir(home);require('./server').main();
