"""Regenerate from the attributed geography catalog after editorial changes."""
from pathlib import Path
import json
folder=Path(__file__).parent
rows=json.loads((folder.parent/'backend/app/catalog.json').read_text(encoding='utf8'))
def quote(value):return "'"+value.replace("'","''")+"'"
sql=['begin;']
for row in rows:
 table=row['type']+'s'
 cols=['id']
 values=[quote(row['id'])]
 if row['parent']:
  cols.append('division' if table=='districts' else 'district')
  values.append(quote(row['parent']))
 cols.extend(['name','bn','point'])
 values.extend([quote(row['name']),quote(row['bn']),f"ST_SetSRID(ST_MakePoint({row['lon']},{row['lat']}),4326)::geography"])
 if 'kind' in row:
  cols.append('kind')
  values.append(quote(row['kind']))
 sql.append(f"insert into public.{table}({','.join(cols)}) values({','.join(values)}) on conflict do nothing;")
 for spot in row.get('spots',[]):
  sql.append(f"insert into public.attractions(destination,name) values({values[0]},{quote(spot)}) on conflict do nothing;")
(folder/'seed.sql').write_text('\n'.join(sql+['commit;']),encoding='utf8')
