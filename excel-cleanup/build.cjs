'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file), 'utf8').replace(/\r\n/g, '\n');
const dist = process.argv[2] || 'node_modules/exceljs';
const lib = fs.readFileSync(path.join(dist,'dist/exceljs.min.js'));
if (createHash('sha256').update(lib).digest('hex') !==
  '7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9')
  throw Error('Expected the original ExcelJS 4.4.0 browser bundle.');
const license = fs.readFileSync(path.join(dist,'LICENSE'),'utf8');
const code = [lib.toString(),read('orders.cjs'),read('workbook.js'),read('ui.js')]
  .map(s => '<script>\n'+s.replace(/<\/script/gi,'<\\/script')+'\n</script>').join('\n');
const output = read('page.html').replace('<!-- BUILD -->', () =>
  '<!-- ExcelJS 4.4.0\n'+license+'-->\n'+code);
fs.writeFileSync(process.argv[3] || 'order-review.html', output);
