// Produce WiX source for the verified portable tree. One stable per-user
// component per file lets Windows Installer repair or remove it independently.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {version} = require('../package.json');
const root = path.resolve(process.argv[2]);
const esc = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const key = s => crypto.createHash('sha256').update('Oddword-x64/' + s).digest('hex').slice(0,32);
const guid = s => key(s).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
const components = [];
function component(name,body) {
  const id = 'C'+key(name);
  components.push('<ComponentRef Id="'+id+'"/>');
  return `<Component Id="${id}" Guid="${guid(name)}" Win64="yes">
    <RegistryValue Root="HKCU" Key="Software\\rokas-c\\Oddword\\Files" Name="${id}" Type="integer" Value="1" KeyPath="yes"/>
    ${body}
  </Component>`;
}
function directory(relative) {
  const children = fs.readdirSync(path.join(root,relative), {withFileTypes:true});
  const entries = children.map(entry => {
    const name = path.posix.join(relative,entry.name);
    if (entry.isDirectory()) return directory(name);
    if (!entry.isFile()) throw Error('Unexpected non-file '+name);
    const id = name === 'Oddword.exe' ? 'HostExe' : 'F'+key(name);
    const shortcut = id === 'HostExe' ?
      '<Shortcut Id="LaunchOddword" Directory="ProgramMenuFolder" Name="Oddword" Target="[#HostExe]" WorkingDirectory="INSTALLFOLDER"/>' : '';
    return component(name,`<File Id="${id}" Source="${esc(path.join(root,name))}"/>${shortcut}`);
  });
  const dirId = relative ? 'D'+key(relative) : 'INSTALLFOLDER';
  entries.push(component('dir/'+relative,`<RemoveFolder Id="R${dirId}" On="uninstall"/>`));
  return `<Directory Id="${dirId}" Name="${esc(path.basename(relative)||'Oddword')}">${entries.join('\n')}</Directory>`;
}
const files = directory('');
fs.writeFileSync(process.argv[3],`<?xml version="1.0" encoding="UTF-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
  <Product Id="*" Name="Oddword" Language="1033" Version="${version}" Manufacturer="rokas-c" UpgradeCode="203656BA-96A7-493A-B80B-C185A6DF4F78">
    <Package InstallerVersion="500" Compressed="yes" InstallScope="perUser" InstallPrivileges="limited"/>
    <MajorUpgrade DowngradeErrorMessage="A newer version of Oddword is already installed."/>
    <MediaTemplate EmbedCab="yes" CompressionLevel="medium"/>
    <Directory Id="TARGETDIR" Name="SourceDir">
      <Directory Id="LocalAppDataFolder">${files}</Directory>
      <Directory Id="ProgramMenuFolder"/>
    </Directory>
    <Feature Id="Game" Title="Oddword" Level="1">${components.join('\n')}</Feature>
  </Product>
</Wix>`);
