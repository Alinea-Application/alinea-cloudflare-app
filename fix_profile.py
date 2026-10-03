import re

profile = open('client/src/pages/Profile.tsx').read()
profile = re.sub(r'        \{/\* Danger Zone \*/\}.*?\n        \}\)\}\n', '', profile, flags=re.DOTALL)
open('client/src/pages/Profile.tsx', 'w').write(profile)
