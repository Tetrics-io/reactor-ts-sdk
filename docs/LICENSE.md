# License

The Tetrics SDK is licensed under **AGPL-3.0-only**.

## What does AGPL-3.0 mean?

The GNU Affero General Public License v3.0 (AGPL-3.0) is a copyleft license that requires:

### Key Requirements

1. **Source Code Disclosure**
   - If you distribute the software, you must make the source code available
   - Recipients must receive the same rights you have

2. **Share-Alike**
   - Any modifications or derivative works must also be licensed under AGPL-3.0
   - You cannot change the license to a more restrictive one

3. **Network Use = Distribution**
   - **This is the key difference from GPL**
   - If you run a modified version of this software as a network service (SaaS/API), you must provide the source code to users
   - Simply using the software over a network (without modification) does NOT trigger this requirement

### Practical Examples

#### ✅ Allowed Uses (No Source Code Required)

**Using the unmodified SDK:**
```typescript
// You can use the SDK as-is in your application
import { TetricsClient } from '@tetrics/sdk'
const client = TetricsClient.fromApiKey(keyId, secret)
// Your application code...
```
- No obligation to share your application code
- You're just using the SDK as a library

**Contributing back to the project:**
```bash
# Fork, modify, and submit a PR
git clone https://github.com/tetrics-io/sdk
# Make improvements
git commit -m "Add new feature"
git push
# Submit PR - source code already public
```

#### ⚠️ Requires Source Code Disclosure

**If you modify the SDK and run it as a network service:**
```typescript
// You modified TetricsClient to add custom features
class MyCustomTetricsClient extends TetricsClient {
  // Your modifications...
}

// You're running this as an API service for users
app.post('/execute', async (req, res) => {
  const client = new MyCustomTetricsClient(...)
  // Users access this over the network
})
```
- ✅ You must provide the modified source code to your users
- ✅ Your modifications must be AGPL-3.0 licensed
- ❌ Your application code using the SDK doesn't need to be shared (only the SDK modifications)

**If you distribute a modified version:**
```bash
# You fork and create your own package
npm publish @mycompany/tetrics-sdk-modified
```
- ✅ Must include AGPL-3.0 license
- ✅ Must provide source code
- ✅ Must document changes

### Comparison with Other Licenses

| License | Source Required on Distribution | Source Required on Network Use | Can Change License |
|---------|--------------------------------|-------------------------------|-------------------|
| **AGPL-3.0** | ✅ Yes | ✅ Yes | ❌ No |
| GPL-3.0 | ✅ Yes | ❌ No | ❌ No |
| MIT | ❌ No | ❌ No | ✅ Yes |
| Apache-2.0 | ❌ No | ❌ No | ✅ Yes |

### Why AGPL-3.0?

The Tetrics project uses AGPL-3.0 to ensure that:

1. **Community Benefits** - Improvements to the SDK benefit everyone
2. **Prevents Proprietary Forks** - Modified versions must remain open source
3. **SaaS Protection** - Services using modified versions must share code

### Commercial Licensing

If AGPL-3.0 doesn't work for your use case, contact us about commercial licensing options:

📧 licensing@tetrics.io

### Common Questions

**Q: Can I use this SDK in my proprietary application?**
A: Yes! As long as you don't modify the SDK itself. Your application code can be proprietary.

**Q: I need to modify the SDK but can't open source it. What can I do?**
A: Contact us about commercial licensing: licensing@tetrics.io

**Q: I'm running a SaaS application using the SDK. Do I need to share code?**
A: Only if you **modified the SDK**. Using the unmodified SDK in your SaaS is fine.

**Q: What counts as a "modification"?**
A: Changes to the SDK source code itself. Using the SDK's public API in your code is not a modification.

**Q: Can I use this in a closed-source internal tool?**
A: Yes, as long as you don't distribute it or offer it as a network service to external users.

### Full License Text

The full AGPL-3.0 license text is available at:
- https://www.gnu.org/licenses/agpl-3.0.txt
- [LICENSE](../LICENSE) file in this repository

### Need Help?

- 📧 Email: legal@tetrics.io
- 🐛 Issues: https://github.com/Tetrics-io/reactor-ts-sdk/issues
- 📖 Documentation: https://tetrics.gitbook.io/x/

---

**Disclaimer**: This is a simplified explanation. For legal matters, consult the full license text and/or legal counsel.
