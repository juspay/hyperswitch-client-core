# [1.14.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.13.0...v1.14.0) (2026-12-11)


### Bug Fixes

* pipeline fixes ([#628](https://github.com/juspay/hyperswitch-client-core/issues/628)) ([d9a9459](https://github.com/juspay/hyperswitch-client-core/commit/d9a94591365e3a1bf9e4b83ad7097e3a4aaae390))
* remove done button from keyboard ([#621](https://github.com/juspay/hyperswitch-client-core/issues/621)) ([312b620](https://github.com/juspay/hyperswitch-client-core/commit/312b62001fd6c046b785a8b3eee18e6396a4d41e))


### Features

* **payment-methods:** add src/payment-methods from react-native-hyperswitch ([#625](https://github.com/juspay/hyperswitch-client-core/issues/625)) ([d9be8f4](https://github.com/juspay/hyperswitch-client-core/commit/d9be8f4b0569c193d2a61e7350e912c647aeeffc))
* **payment-methods:** remove src/payment-methods and add the native PM SDK's changes outside it ([#622](https://github.com/juspay/hyperswitch-client-core/issues/622)) ([324a716](https://github.com/juspay/hyperswitch-client-core/commit/324a716b253025513f67877ecb3def4a7abae638))
* pm-card-form ([#627](https://github.com/juspay/hyperswitch-client-core/issues/627)) ([90db17d](https://github.com/juspay/hyperswitch-client-core/commit/90db17dffc7596332cbcfa3f65ea63d000f79954))

# [1.13.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.12.2...v1.13.0) (2026-12-10)


### Bug Fixes

* avoid sending empty billing address line1 for Apple Pay when street is absent ([#547](https://github.com/juspay/hyperswitch-client-core/issues/547)) ([63253e3](https://github.com/juspay/hyperswitch-client-core/commit/63253e311151973f44ac3be6a55f5b26f5edf6b2))
* **deps:** update vulnerable build and dev-server dependencies ([#615](https://github.com/juspay/hyperswitch-client-core/issues/615)) ([887f837](https://github.com/juspay/hyperswitch-client-core/commit/887f8375abdf9009b524384a8c898f5bb02f859b))
* keyboard avoidance for translucent keyboards and remove stickyPa… ([#589](https://github.com/juspay/hyperswitch-client-core/issues/589)) ([8fade3e](https://github.com/juspay/hyperswitch-client-core/commit/8fade3e318b9ae2d2d6e78a0b47f0acd97c5a67b))
* reacthost-optimizations ([#574](https://github.com/juspay/hyperswitch-client-core/issues/574)) ([8961698](https://github.com/juspay/hyperswitch-client-core/commit/89616986810fc1fb3f223f351cd9ab7983473a0e))
* replaced viewport with rn-safe-area-context ([#560](https://github.com/juspay/hyperswitch-client-core/issues/560)) ([c172c3d](https://github.com/juspay/hyperswitch-client-core/commit/c172c3dd8f1ba20229e903142b043839f8847bcc))
* rescript compilation fix ([#571](https://github.com/juspay/hyperswitch-client-core/issues/571)) ([6150ed7](https://github.com/juspay/hyperswitch-client-core/commit/6150ed7e93be81c0aed1ccc4fc2f70ae258f8dca))
* rn host, update intent & cvc fixes ([#565](https://github.com/juspay/hyperswitch-client-core/issues/565)) ([1357329](https://github.com/juspay/hyperswitch-client-core/commit/13573292b8c3e3c80f330fe71ca887bb3bb0b7ee))
* sdk-config call with auth (client_secret in query, sdkAuthorization in header ([#539](https://github.com/juspay/hyperswitch-client-core/issues/539)) ([3388a70](https://github.com/juspay/hyperswitch-client-core/commit/3388a709beb248b955761a7e5ca1002fea071b6b))
* separate-pmm-module ([#581](https://github.com/juspay/hyperswitch-client-core/issues/581)) ([62604d9](https://github.com/juspay/hyperswitch-client-core/commit/62604d968c7f8aee03277b52bd246e3649621358))
* sheet dismiss animation ([#561](https://github.com/juspay/hyperswitch-client-core/issues/561)) ([bdb6d9b](https://github.com/juspay/hyperswitch-client-core/commit/bdb6d9bcc77f3a79dd0350c21ecc6e798fc60558))
* tab bar gesture lag and navigation ([#590](https://github.com/juspay/hyperswitch-client-core/issues/590)) ([f56de3b](https://github.com/juspay/hyperswitch-client-core/commit/f56de3b6b0b8d33515e561a986ad3ae12625f8b2))
* text color override issue ([#528](https://github.com/juspay/hyperswitch-client-core/issues/528)) ([be8433c](https://github.com/juspay/hyperswitch-client-core/commit/be8433cc3e9487dff4fef1ad099941753a898701))
* updated endpoints and added path append ([#605](https://github.com/juspay/hyperswitch-client-core/issues/605)) ([aa0db25](https://github.com/juspay/hyperswitch-client-core/commit/aa0db2534c1d3551e680aad4f4fd8887b99c2607))


### Features

* add hideCardNicknameField prop to hide the card nickname input ([#556](https://github.com/juspay/hyperswitch-client-core/issues/556)) ([20e58cf](https://github.com/juspay/hyperswitch-client-core/commit/20e58cfc9e0b1e67c8814b1ec10de89bd5b58760))
* add OPPP as dimension for dynamicFields resolution ([#540](https://github.com/juspay/hyperswitch-client-core/issues/540)) ([f4cdf45](https://github.com/juspay/hyperswitch-client-core/commit/f4cdf45e755a1eb9fe6bf93003561b409b8ed0ad))
* add separatorText layout prop to customize the wallet separator ([#557](https://github.com/juspay/hyperswitch-client-core/issues/557)) ([70b57b8](https://github.com/juspay/hyperswitch-client-core/commit/70b57b880861c065244995124dff552e6e53ffaf))
* added hyperswitch and vgs vaulting support ([#566](https://github.com/juspay/hyperswitch-client-core/issues/566)) ([d606952](https://github.com/juspay/hyperswitch-client-core/commit/d606952d7b615fdf929efc39f66e8b9a4fe1df51))
* added payment-methods-management ([#578](https://github.com/juspay/hyperswitch-client-core/issues/578)) ([fa6d533](https://github.com/juspay/hyperswitch-client-core/commit/fa6d533ce9fb3a6013b07c5b5471b6f629674ab3))
* added payment-methods-sdk ([#577](https://github.com/juspay/hyperswitch-client-core/issues/577)) ([9cd51c9](https://github.com/juspay/hyperswitch-client-core/commit/9cd51c99ff992fd34e68ff6a55943223d1bf3165))
* added tappable links ([#607](https://github.com/juspay/hyperswitch-client-core/issues/607)) ([245fe3e](https://github.com/juspay/hyperswitch-client-core/commit/245fe3efedc6885caa8023de96476ad147a2cbe4))
* **api:** added client api and removed pml and customers pml api's ([#543](https://github.com/juspay/hyperswitch-client-core/issues/543)) ([1eea95c](https://github.com/juspay/hyperswitch-client-core/commit/1eea95cec40b8c2636773989bbcb635ff5b5e4a0))
* superposition sdk/config consumption ([#524](https://github.com/juspay/hyperswitch-client-core/issues/524)) ([c4667ff](https://github.com/juspay/hyperswitch-client-core/commit/c4667ff333bec000b3ca1c09c6697de592b121c2))
* wallet widget surface, update-intent guards and wrapper embedding ([#612](https://github.com/juspay/hyperswitch-client-core/issues/612)) ([3a04147](https://github.com/juspay/hyperswitch-client-core/commit/3a0414751b85de7a469583768be9eec670e67027))

# [1.12.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.11.3...v1.12.0) (2026-05-25)


### Features

* added paypal button size customization ([#518](https://github.com/juspay/hyperswitch-client-core/issues/518)) ([b62bd4a](https://github.com/juspay/hyperswitch-client-core/commit/b62bd4a6b709eb9a3fe2f230fbfdba0f1aec1706))
* added wpg DDC with webView ([#520](https://github.com/juspay/hyperswitch-client-core/issues/520)) ([7881118](https://github.com/juspay/hyperswitch-client-core/commit/7881118540a92b81864f9f71dbf527bc65f16a1c))

# [1.11.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.10.2...v1.11.0) (2026-05-18)


### Bug Fixes

* cvv error padding issue ([#513](https://github.com/juspay/hyperswitch-client-core/issues/513)) ([9bf27a5](https://github.com/juspay/hyperswitch-client-core/commit/9bf27a5121328b44535cf31694cafbf78817265c))
* fixed setState renderer bug ([#510](https://github.com/juspay/hyperswitch-client-core/issues/510)) ([0f6c82a](https://github.com/juspay/hyperswitch-client-core/commit/0f6c82afc9fcac328ba2abf3614e37f904dad511))
* respect displaySavedPaymentMethods in accordion view ([#511](https://github.com/juspay/hyperswitch-client-core/issues/511)) ([de30cc5](https://github.com/juspay/hyperswitch-client-core/commit/de30cc55950770382d4ae924b534ce58ed1d1166))
* using styling from native prop for paypal ([#512](https://github.com/juspay/hyperswitch-client-core/issues/512)) ([1a0f3ac](https://github.com/juspay/hyperswitch-client-core/commit/1a0f3acad684c3ac6fda6ad29278b95a92e1305f))


### Features

* add alwaysSendCustomerAcceptance prop ([#502](https://github.com/juspay/hyperswitch-client-core/issues/502)) ([befad04](https://github.com/juspay/hyperswitch-client-core/commit/befad04c564ebf94cff53459a897067c201a77c8))
* add browser info and return URL handling in payment confirmation ([#514](https://github.com/juspay/hyperswitch-client-core/issues/514)) ([01508e1](https://github.com/juspay/hyperswitch-client-core/commit/01508e1e4ca50396c26fc73b20f3a3b2fce4260d))
* Add new layouts and themes with breaking changes for refactor ([#505](https://github.com/juspay/hyperswitch-client-core/issues/505)) ([b35b702](https://github.com/juspay/hyperswitch-client-core/commit/b35b7020fe826f4101e0bb0f4bd379b0c3bdbf02))
* add parseEndpointsConfig for custom endpoint configuration ([#509](https://github.com/juspay/hyperswitch-client-core/issues/509)) ([a6e4ba1](https://github.com/juspay/hyperswitch-client-core/commit/a6e4ba182495f8580b506df259bb0e98b066757c))
* added isCvcComplete event ([#503](https://github.com/juspay/hyperswitch-client-core/issues/503)) ([e50067c](https://github.com/juspay/hyperswitch-client-core/commit/e50067cbb7e9d94f06253ac180d45d1f695b927c))
* implement wallet confirmation callback for payment flows ([#507](https://github.com/juspay/hyperswitch-client-core/issues/507)) ([bbda5d2](https://github.com/juspay/hyperswitch-client-core/commit/bbda5d2017ff8de94e578b48736c86da4d8aefa6))
* integrated paypal sdk flow ([#432](https://github.com/juspay/hyperswitch-client-core/issues/432)) ([5edf9fa](https://github.com/juspay/hyperswitch-client-core/commit/5edf9fa9f7000e22f978625c7e487cd855ffe225))
* redirection in headless ([05b4d58](https://github.com/juspay/hyperswitch-client-core/commit/05b4d584a752ecbe163399e1ec3c4c3d95a7f95e))

## [1.10.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.10.0...v1.10.1) (2026-05-01)


### Bug Fixes

* commented the by mistakenly uncommented code snippet ([#494](https://github.com/juspay/hyperswitch-client-core/issues/494)) ([89abc29](https://github.com/juspay/hyperswitch-client-core/commit/89abc293eed9b71e93c92e5ff4bba17e03d12bed))

# [1.10.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.9.0...v1.10.0) (2026-04-22)


### Bug Fixes

* added sdkAuthorization in the header of eligibility hook ([#472](https://github.com/juspay/hyperswitch-client-core/issues/472)) ([93eb78f](https://github.com/juspay/hyperswitch-client-core/commit/93eb78f0850a057467844c418ddcdfe466e09dff))
* allowing the payment for all the cases and blocking for deny ([#474](https://github.com/juspay/hyperswitch-client-core/issues/474)) ([94b89ee](https://github.com/juspay/hyperswitch-client-core/commit/94b89ee8c79d79cd6f31fe395e846cd3d019dfb3))
* card only guard for eligibility ([#473](https://github.com/juspay/hyperswitch-client-core/issues/473)) ([5d2a8a8](https://github.com/juspay/hyperswitch-client-core/commit/5d2a8a8239e593c0f90224f38ce67e830e934134))
* eligibility paymentid consumption and unused vars removed ([#490](https://github.com/juspay/hyperswitch-client-core/issues/490)) ([51bcbeb](https://github.com/juspay/hyperswitch-client-core/commit/51bcbebc25ae719babd66ce2d60777c0c79dd861))
* removed redundant useEffect ([#489](https://github.com/juspay/hyperswitch-client-core/issues/489)) ([5ee5655](https://github.com/juspay/hyperswitch-client-core/commit/5ee56553644badb48aea4513fefc89f42392d668))
* removed the regex check for client_secret ([#477](https://github.com/juspay/hyperswitch-client-core/issues/477)) ([8fa8412](https://github.com/juspay/hyperswitch-client-core/commit/8fa8412c6648dae372cb5a0641c055eb9db688c2))
* stabilize Detox CI and test flows ([#413](https://github.com/juspay/hyperswitch-client-core/issues/413)) ([832efbf](https://github.com/juspay/hyperswitch-client-core/commit/832efbfd8d0cf1118ae44ab9fc5584e2a01cf6ae))


### Features

* add 'eft' to payment method priority array ([#457](https://github.com/juspay/hyperswitch-client-core/issues/457)) ([97f7b28](https://github.com/juspay/hyperswitch-client-core/commit/97f7b2891c2f91555c0beabec7e2615a073b73db))
* add update intent event handling and improve payment intent cre… ([#476](https://github.com/juspay/hyperswitch-client-core/issues/476)) ([8176cfc](https://github.com/juspay/hyperswitch-client-core/commit/8176cfca7b3a1fd233c5b72295384c55a215f76e))
* added subscription based events ([#429](https://github.com/juspay/hyperswitch-client-core/issues/429)) ([75d9463](https://github.com/juspay/hyperswitch-client-core/commit/75d946356b39230849e0dfff9124c4cf16ed4fae))
* added support for sdkAuthorization parameter ([#444](https://github.com/juspay/hyperswitch-client-core/issues/444)) ([21b5ddb](https://github.com/juspay/hyperswitch-client-core/commit/21b5ddb6f64cabf413890ba2eb5be773d8903685))
* added support for structured layout configuration ([#438](https://github.com/juspay/hyperswitch-client-core/issues/438)) ([120a262](https://github.com/juspay/hyperswitch-client-core/commit/120a26214cb12236fb5987e6043d0e22e9a61f38))
* **api:** eligibility check ([#470](https://github.com/juspay/hyperswitch-client-core/issues/470)) ([4d1f420](https://github.com/juspay/hyperswitch-client-core/commit/4d1f420fcd91e5b3ddb3d6235f146fd0683fe331))
* enhance UpdateIntentHook with additional SDK states and improve… ([#488](https://github.com/juspay/hyperswitch-client-core/issues/488)) ([0817416](https://github.com/juspay/hyperswitch-client-core/commit/0817416eb7cf2929f5782e1e2c97ee17b39d6494))
* hook to notify of failed confirm action on invalid form ([#459](https://github.com/juspay/hyperswitch-client-core/issues/459)) ([dbf3bbc](https://github.com/juspay/hyperswitch-client-core/commit/dbf3bbc607d3de79c28ffc8c94ee8cd321c361a5))

# [1.9.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.8.8...v1.9.0) (2026-02-27)


### Features

* moved fetch rescript type def from local to external package, converge on shared-code ([#415](https://github.com/juspay/hyperswitch-client-core/issues/415)) ([dfaf428](https://github.com/juspay/hyperswitch-client-core/commit/dfaf428166c04312188b8414a0f5cf787269739b))

## [1.8.2](https://github.com/juspay/hyperswitch-client-core/compare/v1.8.1...v1.8.2) (2025-11-07)


### Bug Fixes

* payment type added ([af41203](https://github.com/juspay/hyperswitch-client-core/commit/af41203e430fa139cb6183ab0410478811bdb910))

# [1.8.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.7.2...v1.8.0) (2025-09-25)


### Features

* web apple pay fix ([7c9f6ef](https://github.com/juspay/hyperswitch-client-core/commit/7c9f6ef184a63e0530ce62398f88a4255e89de1b))

## [1.7.2](https://github.com/juspay/hyperswitch-client-core/compare/v1.7.1...v1.7.2) (2025-07-30)


### Bug Fixes

* cvc/expiry removed on brand change from none to something ([#348](https://github.com/juspay/hyperswitch-client-core/issues/348)) ([5764bca](https://github.com/juspay/hyperswitch-client-core/commit/5764bca78c44f6ebf09ca03a23cbfffe8dce8099))

## [1.7.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.7.0...v1.7.1) (2025-07-11)


### Bug Fixes

* ref updated ([3d48515](https://github.com/juspay/hyperswitch-client-core/commit/3d48515627aa666c0b1a5e99949887e401e2991e))
* scrollbar fix in lite ([#338](https://github.com/juspay/hyperswitch-client-core/issues/338)) ([b83f5b0](https://github.com/juspay/hyperswitch-client-core/commit/b83f5b041c0018caa4df070290d5eb93b7faba18))
* staged lite sdk for release 1.7.2 ([18fcc91](https://github.com/juspay/hyperswitch-client-core/commit/18fcc91f930d83560ec093743519e4bd7a4eb9b3))

# [1.7.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.6.1...v1.7.0) (2025-06-25)


### Features

* added expressCheckoutWidget for android ([#271](https://github.com/juspay/hyperswitch-client-core/issues/271)) ([dcfab2d](https://github.com/juspay/hyperswitch-client-core/commit/dcfab2dd3bd1803ca24e5870e71c904d2ff191b3))

## [1.6.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.6.0...v1.6.1) (2025-06-20)


### Bug Fixes

* state field empty fix ([62f714e](https://github.com/juspay/hyperswitch-client-core/commit/62f714e8e416eb036b1b7cc90135ab113fa7e19a))

# [1.6.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.5.0...v1.6.0) (2025-06-20)


### Features

* wallet missing field collection ([1dfef7f](https://github.com/juspay/hyperswitch-client-core/commit/1dfef7f9e2e3a4f9f45b81354fb7ce8a9af6ed99))

# [1.5.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.4.2...v1.5.0) (2025-06-18)


### Features

* logs for co-badged feature ([#294](https://github.com/juspay/hyperswitch-client-core/issues/294)) ([9d79ae0](https://github.com/juspay/hyperswitch-client-core/commit/9d79ae0b606810f3a50a6f16e5e81a3dc484d727))

## [1.4.2](https://github.com/juspay/hyperswitch-client-core/compare/v1.4.1...v1.4.2) (2025-06-06)


### Bug Fixes

* **apay:** fixing the state code mapping ([#300](https://github.com/juspay/hyperswitch-client-core/issues/300)) ([e440545](https://github.com/juspay/hyperswitch-client-core/commit/e440545dfd71697e3d9a8cd2406d899b17ba851d))

## [1.4.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.4.0...v1.4.1) (2025-06-02)


### Bug Fixes

* detox: Navigation between saved screen and payment sheet ([#293](https://github.com/juspay/hyperswitch-client-core/issues/293)) ([34f8ad5](https://github.com/juspay/hyperswitch-client-core/commit/34f8ad574c0e71907c5a841435a148f19e254ad1))

# [1.4.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.3.0...v1.4.0) (2025-05-22)


### Bug Fixes

* modified the android & IOS scripts in package.json ([#282](https://github.com/juspay/hyperswitch-client-core/issues/282)) ([21c5288](https://github.com/juspay/hyperswitch-client-core/commit/21c5288bec7492b98aacf51323d64e9892c20c7f))


### Features

* added ACH Bank Debit ([#286](https://github.com/juspay/hyperswitch-client-core/issues/286)) ([5878067](https://github.com/juspay/hyperswitch-client-core/commit/58780679519f69682dfc81624980594166c9bc65))

# [1.3.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.2.0...v1.3.0) (2025-05-16)


### Features

* integrated Bacs Bank Debit ([#214](https://github.com/juspay/hyperswitch-client-core/issues/214)) ([76ee80e](https://github.com/juspay/hyperswitch-client-core/commit/76ee80e4c5266c30c49b76c5ec1b2fa8a56ec024))

# [1.2.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.7...v1.2.0) (2025-05-16)


### Features

* added ACH Bank Transfer ([#217](https://github.com/juspay/hyperswitch-client-core/issues/217)) ([6b8d84e](https://github.com/juspay/hyperswitch-client-core/commit/6b8d84e3930e0086ed89acb15793c96fb375e6e6))

## [1.1.7](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.6...v1.1.7) (2025-05-15)


### Bug Fixes

* added cache or memo to icon ([#285](https://github.com/juspay/hyperswitch-client-core/issues/285)) ([832231f](https://github.com/juspay/hyperswitch-client-core/commit/832231f920963369afa7267f9894eacb31b2106f))

## [1.1.6](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.5...v1.1.6) (2025-05-07)


### Bug Fixes

* detox github workflow fix ([#279](https://github.com/juspay/hyperswitch-client-core/issues/279)) ([a2519dd](https://github.com/juspay/hyperswitch-client-core/commit/a2519dd47daa21d4e4d6c3c748859df75833fe33))

## [1.1.5](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.4...v1.1.5) (2025-05-06)


### Bug Fixes

* added reactNativeTracing integration ([#275](https://github.com/juspay/hyperswitch-client-core/issues/275)) ([2f1da0d](https://github.com/juspay/hyperswitch-client-core/commit/2f1da0d9d2cbfbcf2ac2e1fdd2e4fc73736f447c))
* removed rn cache ([#277](https://github.com/juspay/hyperswitch-client-core/issues/277)) ([dd48887](https://github.com/juspay/hyperswitch-client-core/commit/dd488875a1573ba58af7cb2d105ce7afc8507923))
* **s3-cache:** removed pako for decompression and removed cache ([#258](https://github.com/juspay/hyperswitch-client-core/issues/258)) ([6a92b6d](https://github.com/juspay/hyperswitch-client-core/commit/6a92b6d34ae52c5701fc237dbcffc9556494c207))

## [1.1.4](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.3...v1.1.4) (2025-05-02)


### Bug Fixes

* redirection issue in ios ([#273](https://github.com/juspay/hyperswitch-client-core/issues/273)) ([af691a6](https://github.com/juspay/hyperswitch-client-core/commit/af691a64e1b1cd2dd20198b60ab4b1e888610dee))

## [1.1.3](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.2...v1.1.3) (2025-04-29)


### Bug Fixes

* state field error msg fix ([#269](https://github.com/juspay/hyperswitch-client-core/issues/269)) ([d8f8bd7](https://github.com/juspay/hyperswitch-client-core/commit/d8f8bd70736a159daa42f9fc4a3dc37db4f7c9ac))

## [1.1.2](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.1...v1.1.2) (2025-04-29)


### Bug Fixes

* remove popup / use ephemeral web session for card payments ([#267](https://github.com/juspay/hyperswitch-client-core/issues/267)) ([848f57d](https://github.com/juspay/hyperswitch-client-core/commit/848f57d088abd2f66f71a6dbc32507d9ce14b5ff))

## [1.1.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.1.0...v1.1.1) (2025-04-28)


### Bug Fixes

* active opacity issue for picker component ([#262](https://github.com/juspay/hyperswitch-client-core/issues/262)) ([423a780](https://github.com/juspay/hyperswitch-client-core/commit/423a780826fac4c271bf9af231541923145ebd64))

# [1.1.0](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.10...v1.1.0) (2025-03-26)


### Features

* **cobadge card, netecetera, hyperota and other changes:** new features ([284e2a0](https://github.com/juspay/hyperswitch-client-core/commit/284e2a08bb0ea905b008a93d0df05e9670dd4ae2))

## [1.0.10](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.9...v1.0.10) (2025-03-24)


### Bug Fixes

* conditionally overwrite threeDSAppRequestorURL for Android ([#249](https://github.com/juspay/hyperswitch-client-core/issues/249)) ([e79664b](https://github.com/juspay/hyperswitch-client-core/commit/e79664b23b4567108fcd54378ebb56d051344def))

## [1.0.9](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.8...v1.0.9) (2025-03-21)


### Bug Fixes

* blocked logs for on prem merchants ([#204](https://github.com/juspay/hyperswitch-client-core/issues/204)) ([59372db](https://github.com/juspay/hyperswitch-client-core/commit/59372db8e3fc3796c8d21c6fa6daa3006886cfd5))

## [1.0.8](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.7...v1.0.8) (2025-03-21)


### Bug Fixes

* sentry ([#250](https://github.com/juspay/hyperswitch-client-core/issues/250)) ([d6f4ac2](https://github.com/juspay/hyperswitch-client-core/commit/d6f4ac253c23d0bfc63df21ddeca15f04bdf37a5))

## [1.0.7](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.6...v1.0.7) (2025-03-21)


### Bug Fixes

* sentry dsn ([#240](https://github.com/juspay/hyperswitch-client-core/issues/240)) ([62b280a](https://github.com/juspay/hyperswitch-client-core/commit/62b280ab3221cdd00dacb938ab96a1988efbd813))

## [1.0.6](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.5...v1.0.6) (2025-03-21)


### Bug Fixes

* removed samsung pay dependency ([11784d7](https://github.com/juspay/hyperswitch-client-core/commit/11784d728dd10b1a83eea550d0d92d6a5fb8546a))

## [1.0.5](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.4...v1.0.5) (2025-03-21)


### Bug Fixes

* updated the regex for cartes Bancaires ([#241](https://github.com/juspay/hyperswitch-client-core/issues/241)) ([f1d7a5c](https://github.com/juspay/hyperswitch-client-core/commit/f1d7a5c00a33a877a2c32ae7f332fd93c04c3866))

## [1.0.4](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.3...v1.0.4) (2025-03-21)


### Bug Fixes

* oob return url for netcetera android ([#246](https://github.com/juspay/hyperswitch-client-core/issues/246)) ([fef4c8f](https://github.com/juspay/hyperswitch-client-core/commit/fef4c8f5943115488ab70ed6d50c3d16247a0d7f))

## [1.0.3](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.2...v1.0.3) (2025-03-19)


### Bug Fixes

* co-badged card selection when priority scheme disabled ([#237](https://github.com/juspay/hyperswitch-client-core/issues/237)) ([e4bcede](https://github.com/juspay/hyperswitch-client-core/commit/e4bcedef082e890e384ffee887f289a47f0ce35d))

## [1.0.2](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.1...v1.0.2) (2025-03-17)


### Bug Fixes

* fixed card brand validation for mastercard ([#243](https://github.com/juspay/hyperswitch-client-core/issues/243)) ([47cc3ac](https://github.com/juspay/hyperswitch-client-core/commit/47cc3ace5654d89dcf2a0f6aa6195aa6e6ad1ef9))

## [1.0.1](https://github.com/juspay/hyperswitch-client-core/compare/v1.0.0...v1.0.1) (2025-03-16)


### Bug Fixes

* global context hierarchy ([#239](https://github.com/juspay/hyperswitch-client-core/issues/239)) ([a2a80b8](https://github.com/juspay/hyperswitch-client-core/commit/a2a80b82e6c15985be75422e39f79199e361898f))

# 1.0.0 (2025-03-07)


### Bug Fixes

* active scrollview height ([d3664ac](https://github.com/juspay/hyperswitch-client-core/commit/d3664ac0ef8d17fcd4135147765797b67bbb4549))
* add spaces to last name ([#169](https://github.com/juspay/hyperswitch-client-core/issues/169)) ([1a669c1](https://github.com/juspay/hyperswitch-client-core/commit/1a669c1a3f17ebd87f12b5be8eaa4f157fc99ec9))
* added checkbox for saved payment method screen with conditions t… ([#16](https://github.com/juspay/hyperswitch-client-core/issues/16)) ([7b201c6](https://github.com/juspay/hyperswitch-client-core/commit/7b201c6c66c19482ae066032081f07471719b45a))
* added client_core_version to LoggerUtils ([c6c795b](https://github.com/juspay/hyperswitch-client-core/commit/c6c795b0cc86094b8fb76aa782503b4b1f749361))
* added defaultTick icon for SavedPM ([#152](https://github.com/juspay/hyperswitch-client-core/issues/152)) ([8967a2a](https://github.com/juspay/hyperswitch-client-core/commit/8967a2a5d5d9d13ffd83cc4cc4e5bab5ade7cdd3))
* added Locale support for error messages ([#15](https://github.com/juspay/hyperswitch-client-core/issues/15)) ([ecef552](https://github.com/juspay/hyperswitch-client-core/commit/ecef552422d2ead7bedb63c1aac53082bd24ebe1))
* added locale support for hardcoded wallet description string ([#57](https://github.com/juspay/hyperswitch-client-core/issues/57)) ([e182df9](https://github.com/juspay/hyperswitch-client-core/commit/e182df9460396247a85ff6a5b450f7999f84010a))
* added locale support for saved payment method screen ([#39](https://github.com/juspay/hyperswitch-client-core/issues/39)) ([132d35e](https://github.com/juspay/hyperswitch-client-core/commit/132d35e37bf3107761dd119e21c4069f1c7b7d0a))
* added max cvv length support ([#154](https://github.com/juspay/hyperswitch-client-core/issues/154)) ([36a6c26](https://github.com/juspay/hyperswitch-client-core/commit/36a6c26f738ef9c43404c7d9377c4642d6e3423a))
* added SafeArea top for iOS & removed unused dependencies ([#2](https://github.com/juspay/hyperswitch-client-core/issues/2)) ([a3d7155](https://github.com/juspay/hyperswitch-client-core/commit/a3d7155b9d788076236abe53dd23cee88e908ad7))
* added Scancard and Netcetera as optional dependecy ([4bd0ea8](https://github.com/juspay/hyperswitch-client-core/commit/4bd0ea8708398d3380985685102f98ae55cad7ab))
* added sdk version to logs ([#37](https://github.com/juspay/hyperswitch-client-core/issues/37)) ([d5e1781](https://github.com/juspay/hyperswitch-client-core/commit/d5e17818bd00f3d5108cc4450fe436f628effe71))
* android launch command added and keyboard hack removed ([c20c098](https://github.com/juspay/hyperswitch-client-core/commit/c20c09814ae6d4d5958d00100b1c0dfabb1789c9))
* animation fix on payment sheet ([#3](https://github.com/juspay/hyperswitch-client-core/issues/3)) ([402a6e6](https://github.com/juspay/hyperswitch-client-core/commit/402a6e6be7d097e064f5ba0001c75bb5517807f0))
* appearance fixes ([e62c919](https://github.com/juspay/hyperswitch-client-core/commit/e62c9193de9c982849a38f350d48870bad31c7c8))
* apple pay data collection fix ([3400854](https://github.com/juspay/hyperswitch-client-core/commit/3400854bd134fabd13ae9b62d549096c23e11980))
* applepay appearance fix ([#62](https://github.com/juspay/hyperswitch-client-core/issues/62)) ([0b54035](https://github.com/juspay/hyperswitch-client-core/commit/0b54035b4760b6153c35a64fcde1b119f9065b8b))
* autoComplete text (keyboard flicker) ([b0553bd](https://github.com/juspay/hyperswitch-client-core/commit/b0553bda6d7ddbb89490492ac5476c2d793de10f))
* border-width and radius value fixed ([#161](https://github.com/juspay/hyperswitch-client-core/issues/161)) ([91a35c9](https://github.com/juspay/hyperswitch-client-core/commit/91a35c94aafe72cd554689c40ac39deffc1bf5b5))
* co-badged scheme selection issue ([#226](https://github.com/juspay/hyperswitch-client-core/issues/226)) ([dc1aa18](https://github.com/juspay/hyperswitch-client-core/commit/dc1aa188bcb42ca9414878372af0b6c198bc068f))
* code-push-patch conflict ([990f272](https://github.com/juspay/hyperswitch-client-core/commit/990f272e7212a5984156ac247270f837e0eefa21))
* customer acceptance and nickname was not being sent in confirm p… ([#8](https://github.com/juspay/hyperswitch-client-core/issues/8)) ([aec578d](https://github.com/juspay/hyperswitch-client-core/commit/aec578df92fe5603e3d3e0302774982a2ded80da))
* customer acceptance logic fixes ([37d3c42](https://github.com/juspay/hyperswitch-client-core/commit/37d3c42bf8eddbf77c76d4331cfcc0836818325d))
* customTab height fix ([#166](https://github.com/juspay/hyperswitch-client-core/issues/166)) ([db1fdff](https://github.com/juspay/hyperswitch-client-core/commit/db1fdfff3519862eb9025c11c1b2ac6a860433b4))
* fix error description on input fields ([#53](https://github.com/juspay/hyperswitch-client-core/issues/53)) ([3f7f512](https://github.com/juspay/hyperswitch-client-core/commit/3f7f512bd977d33530e742b3c6f7c3d37d8a1406))
* fix hooks issues ([#9](https://github.com/juspay/hyperswitch-client-core/issues/9)) ([40013b3](https://github.com/juspay/hyperswitch-client-core/commit/40013b36c1afa72f1625050c119918a2f1f75c8b))
* fix: Headless function error handling ([ec453c4](https://github.com/juspay/hyperswitch-client-core/commit/ec453c436adf8be312d535b82b856eb76508e058))
* fixed CardHolderName value and added lanugage support for error messages ([#11](https://github.com/juspay/hyperswitch-client-core/issues/11)) ([fee919f](https://github.com/juspay/hyperswitch-client-core/commit/fee919f09ad2265da31dbe56341b56b87598ae23))
* fixed First Name and Last Name ([#13](https://github.com/juspay/hyperswitch-client-core/issues/13)) ([c7bafbd](https://github.com/juspay/hyperswitch-client-core/commit/c7bafbd08ae9eaaf1a4dbf31bc0868fa0b52950e))
* fixed name not displaying and custom picker should pick initial value ([#12](https://github.com/juspay/hyperswitch-client-core/issues/12)) ([7b61844](https://github.com/juspay/hyperswitch-client-core/commit/7b6184406967054b129c402e998e355e77324848))
* fixed payment sheet and saved payment screen modal texts ([#20](https://github.com/juspay/hyperswitch-client-core/issues/20)) ([b9d3e39](https://github.com/juspay/hyperswitch-client-core/commit/b9d3e39826a7d0fb5e05ea3743cc4794695b700c))
* fixed wrong validation in country state data s3 api call ([#184](https://github.com/juspay/hyperswitch-client-core/issues/184)) ([2695c7a](https://github.com/juspay/hyperswitch-client-core/commit/2695c7a69ef0ebe84e49f3cb0cecbce7bc440aaa))
* flutter-crash-fix ([8469a8d](https://github.com/juspay/hyperswitch-client-core/commit/8469a8db298e1694f9923e65419fe5075af927e6))
* headless edge case ([0fa4a40](https://github.com/juspay/hyperswitch-client-core/commit/0fa4a40e64afd7844fdc9968da150c52752d0b03))
* headless error message ([64ee0e7](https://github.com/juspay/hyperswitch-client-core/commit/64ee0e7fea52e03a8bdbbec5986a2366c78dacf5))
* height Issue fix ([f829f0e](https://github.com/juspay/hyperswitch-client-core/commit/f829f0e70d7c638e273f2ff3d42cd4fcf858ba86))
* infinite Loading Issue fix in various PM ([9961a31](https://github.com/juspay/hyperswitch-client-core/commit/9961a314f9ebf366dbb167a12f6fcb2114f1a18a))
* keyboard dismiss click on tooltip ([2ddacad](https://github.com/juspay/hyperswitch-client-core/commit/2ddacad2578a8264f8c82bae7c210382c46cb5bd))
* keyboard dismiss on tooltip visibility and common logic for padding ([145ace7](https://github.com/juspay/hyperswitch-client-core/commit/145ace7704e0c99e267b09c6637b7e8c1347eaed))
* loading Overlay to stop interaction ([7fc0ff3](https://github.com/juspay/hyperswitch-client-core/commit/7fc0ff374ec7c2ab847e5a22be663aec8cba04bd))
* migrated e2e pipelines to actions v4 ([#203](https://github.com/juspay/hyperswitch-client-core/issues/203)) ([1783713](https://github.com/juspay/hyperswitch-client-core/commit/1783713c38bfef7d2e66712efe555ca9c4eb8c19))
* minimum height added to handle abruptness ([16c5a48](https://github.com/juspay/hyperswitch-client-core/commit/16c5a4899986fba878d8bb264df2b8d444e36c64))
* modal header UI ([#111](https://github.com/juspay/hyperswitch-client-core/issues/111)) ([0ceeed4](https://github.com/juspay/hyperswitch-client-core/commit/0ceeed4a5e967bb16fb9f31e170bf03c78ab2919))
* Modal Header Webview styling ([edc0de8](https://github.com/juspay/hyperswitch-client-core/commit/edc0de84f27af0c6258aab2f72a61bd1e56ab517))
* moved `defaultView` prop from `hyperParams` to `configuration` object ([#216](https://github.com/juspay/hyperswitch-client-core/issues/216)) ([49df0af](https://github.com/juspay/hyperswitch-client-core/commit/49df0af30ef139bd28fb766d625284371fb1aa3c))
* multiple email fields merged ([#200](https://github.com/juspay/hyperswitch-client-core/issues/200)) ([bb2fe34](https://github.com/juspay/hyperswitch-client-core/commit/bb2fe34fefeee8d0279e7cd200430dd9c472894a))
* name and custom picker ([#14](https://github.com/juspay/hyperswitch-client-core/issues/14)) ([d16a09e](https://github.com/juspay/hyperswitch-client-core/commit/d16a09e5e9d86deab0924289733cd52569bf01bd))
* native navigation overlapping with confirm btn ([#170](https://github.com/juspay/hyperswitch-client-core/issues/170)) ([54f2284](https://github.com/juspay/hyperswitch-client-core/commit/54f2284dafb14584a439795a795f7d292e352df2))
* netcetera fixes ([a402755](https://github.com/juspay/hyperswitch-client-core/commit/a402755ab82af62102613ef2a3ca7c9dcb856ff9))
* netcetera initialisation multiple times ([5dacfeb](https://github.com/juspay/hyperswitch-client-core/commit/5dacfebfe6026c1ff82a04f74a20d92aa089a9b8))
* nickname input field and validation ([#191](https://github.com/juspay/hyperswitch-client-core/issues/191)) ([e1d7256](https://github.com/juspay/hyperswitch-client-core/commit/e1d72566110d8441bd3afb763bcd898ec07477ca))
* no change in nickname if user send empty string in nickname field ([#194](https://github.com/juspay/hyperswitch-client-core/issues/194)) ([f4ee5bd](https://github.com/juspay/hyperswitch-client-core/commit/f4ee5bdd9a39c2c2464823c910d4db14269c6617))
* orientation change field breaking fix ([ad1ae58](https://github.com/juspay/hyperswitch-client-core/commit/ad1ae58e1505e8564261a83720b4ca9ad6b0c304))
* padding in scrollview bottomsheet ([#172](https://github.com/juspay/hyperswitch-client-core/issues/172)) ([9799eba](https://github.com/juspay/hyperswitch-client-core/commit/9799ebadf88c39e810ebf956cfbf7522ba703b77))
* patch flutter 1.3.1-patch1 ([297f60b](https://github.com/juspay/hyperswitch-client-core/commit/297f60b02497fefaf49694156ef8c33e2e5bb186))
* payment session call fix ([8f94380](https://github.com/juspay/hyperswitch-client-core/commit/8f943802da884424e851c3df8e852a3ee0c9bcb2))
* pipeline fix ([#205](https://github.com/juspay/hyperswitch-client-core/issues/205)) ([e757455](https://github.com/juspay/hyperswitch-client-core/commit/e7574557af5bb39db5af192abd3a024f517aa35f))
* primary button color fixes ([514b8ff](https://github.com/juspay/hyperswitch-client-core/commit/514b8ff5e1bf347e37543a7f6e17291cd38b5a8b))
* remove leading spaces on nickname input field ([#198](https://github.com/juspay/hyperswitch-client-core/issues/198)) ([1b6a0a2](https://github.com/juspay/hyperswitch-client-core/commit/1b6a0a206e6b67f76684ae70427a97fc90b1a5ae))
* removed error-msg on initial focus ([#159](https://github.com/juspay/hyperswitch-client-core/issues/159)) ([a26e086](https://github.com/juspay/hyperswitch-client-core/commit/a26e086e8de512f2b8ac6c172d6f67fa985efbba))
* removed the focus on confirm click ([#158](https://github.com/juspay/hyperswitch-client-core/issues/158)) ([6a60516](https://github.com/juspay/hyperswitch-client-core/commit/6a60516b43b097f8499123d2cb52eb23035e46d9))
* removing card_holder_name if present in saved cards flow ([#26](https://github.com/juspay/hyperswitch-client-core/issues/26)) ([bc768ce](https://github.com/juspay/hyperswitch-client-core/commit/bc768ce6791ef0cc828e8dbd858829730c74f82a))
* removing plaid dependency temp ([162cfec](https://github.com/juspay/hyperswitch-client-core/commit/162cfece184267cdb27b4f0a93568a776cf6288c))
* rescript compilation errors ([8845fb6](https://github.com/juspay/hyperswitch-client-core/commit/8845fb68e290ea54c004ca1fc1491a8e7a539785))
* revert PR stop progressbar for frictionless flow ([da7a703](https://github.com/juspay/hyperswitch-client-core/commit/da7a703672e852cf415fba10cb912f467a21d5da))
* rounded corner fix ([68ef192](https://github.com/juspay/hyperswitch-client-core/commit/68ef192b055b29d77e676e19dd6215d4d00d2fab))
* save new payment method flow ([#130](https://github.com/juspay/hyperswitch-client-core/issues/130)) ([d62cab9](https://github.com/juspay/hyperswitch-client-core/commit/d62cab9a9a11c31ca5d9958fae657aa47c4da7a8))
* saved pm sorting logic ([4e01c75](https://github.com/juspay/hyperswitch-client-core/commit/4e01c75666a6ee48224f5bb4392e16a55b77ea7a))
* Scrollview keyboardShouldPersistTaps fix ([68c3ed2](https://github.com/juspay/hyperswitch-client-core/commit/68c3ed2e0b400e225e9fd097ce663c7c6d722760))
* sentry initialization removed for Headless Mode ([b545f92](https://github.com/juspay/hyperswitch-client-core/commit/b545f9219e1dd46458996822d9a159cb8639111e))
* sentry initialization removed for Headless Mode ([#17](https://github.com/juspay/hyperswitch-client-core/issues/17)) ([7a89bc3](https://github.com/juspay/hyperswitch-client-core/commit/7a89bc3952f6bc15ec9ba09c0f53cc3b8e01fc31))
* sheet dismiss timeout fixes ([b1cc6e8](https://github.com/juspay/hyperswitch-client-core/commit/b1cc6e842d50a2ca6c3a99eef3007519d483b221))
* stop progressbar for frictionless flow ([6dda2ee](https://github.com/juspay/hyperswitch-client-core/commit/6dda2ee70fc42f49b982253b20a61bec835561d3))
* theme support for Platform Pay Buttons ([e766bf7](https://github.com/juspay/hyperswitch-client-core/commit/e766bf7e82d912bdcfb9498f59d806a188cea364))
* tooltip position correction ([82f7a73](https://github.com/juspay/hyperswitch-client-core/commit/82f7a730f0e388a8320d66eeaeabde5bdcc31138))
* translation for cardHolderName is fixed ([#180](https://github.com/juspay/hyperswitch-client-core/issues/180)) ([ce63430](https://github.com/juspay/hyperswitch-client-core/commit/ce63430d86f318a413db80a1f6b1afd33b1288d6))
* ui and config for pmm ([#109](https://github.com/juspay/hyperswitch-client-core/issues/109)) ([319a65d](https://github.com/juspay/hyperswitch-client-core/commit/319a65d4e632126eac1ebfd3daed3633a026d0da))
* ui interaction for ClickableTextElement ([#160](https://github.com/juspay/hyperswitch-client-core/issues/160)) ([2fa238a](https://github.com/juspay/hyperswitch-client-core/commit/2fa238a8a7c57b7d71774c2366e7cf7187b2995c))
* validation errors on blur for nickname ([#151](https://github.com/juspay/hyperswitch-client-core/issues/151)) ([8991212](https://github.com/juspay/hyperswitch-client-core/commit/89912122f391eb4a1236a3ed57e01a5ed42b505b))
* validation messages for cvv and expiry-date ([#155](https://github.com/juspay/hyperswitch-client-core/issues/155)) ([ed073e4](https://github.com/juspay/hyperswitch-client-core/commit/ed073e4d3323eee614f4f3aed555fe9f8a14b942))
* validation rules for card holder's name and nickname ([#143](https://github.com/juspay/hyperswitch-client-core/issues/143)) ([5e9a5f4](https://github.com/juspay/hyperswitch-client-core/commit/5e9a5f4e61fdcf00fd1b1467672472150216c9c0))


### Features

* added api in demo server to replicate s2s call for pmm ([#122](https://github.com/juspay/hyperswitch-client-core/issues/122)) ([2fbeaf9](https://github.com/juspay/hyperswitch-client-core/commit/2fbeaf9c9df89a6c46ce1e0bb31a71702eaf88b9))
* added card network supported validation ([#189](https://github.com/juspay/hyperswitch-client-core/issues/189)) ([ee551f4](https://github.com/juspay/hyperswitch-client-core/commit/ee551f4200f18752875f846f908bd4b3e165b35a))
* added conditional S3 api call and used local states and countries for gpay and applepay ([#182](https://github.com/juspay/hyperswitch-client-core/issues/182)) ([3c658a1](https://github.com/juspay/hyperswitch-client-core/commit/3c658a194ff0703945b2f24e7c572859c03e4093))
* added cvv field on saved pm screen ([#18](https://github.com/juspay/hyperswitch-client-core/issues/18)) ([805f970](https://github.com/juspay/hyperswitch-client-core/commit/805f970c2a76cf5ee6592613cefeb3d72c6be668))
* added device check and logs ([#215](https://github.com/juspay/hyperswitch-client-core/issues/215)) ([eae1811](https://github.com/juspay/hyperswitch-client-core/commit/eae181132d19172b7c839450b239ae95e541a93e))
* added external 3ds support using netcetera ([#6](https://github.com/juspay/hyperswitch-client-core/issues/6)) ([4007585](https://github.com/juspay/hyperswitch-client-core/commit/4007585f6d4c56795b78a41433001251c819ba44))
* added payment method - EPS ([#54](https://github.com/juspay/hyperswitch-client-core/issues/54)) ([2fe9ccf](https://github.com/juspay/hyperswitch-client-core/commit/2fe9ccf6952ab8ec7b14864b6bb7c8410fa11d48))
* added payment method - sofort ([#60](https://github.com/juspay/hyperswitch-client-core/issues/60)) ([30611c4](https://github.com/juspay/hyperswitch-client-core/commit/30611c4210db39b832e6000a4d4d32b07a67e673))
* added payment method - trustly ([#64](https://github.com/juspay/hyperswitch-client-core/issues/64)) ([2abedcb](https://github.com/juspay/hyperswitch-client-core/commit/2abedcb27c42778eb38d110b296fcb94a7038617))
* added payment method iDEAL ([#59](https://github.com/juspay/hyperswitch-client-core/issues/59)) ([73d62e4](https://github.com/juspay/hyperswitch-client-core/commit/73d62e4035f88987d2b5cd34ccf08b7c47b81298))
* added portal support ([#210](https://github.com/juspay/hyperswitch-client-core/issues/210)) ([4847701](https://github.com/juspay/hyperswitch-client-core/commit/48477015357ab1a6b91581656a6da956595ab1be))
* added react native detox framework for e2e automation ([#165](https://github.com/juspay/hyperswitch-client-core/issues/165)) ([0145a42](https://github.com/juspay/hyperswitch-client-core/commit/0145a4296c0552a272e3e665b282334af1d90fbe))
* added samsung pay ([#112](https://github.com/juspay/hyperswitch-client-core/issues/112)) ([a5056fd](https://github.com/juspay/hyperswitch-client-core/commit/a5056fd7cb48e3726ba45bc667d7551d44285d15))
* added support to collect billing from spay ([#224](https://github.com/juspay/hyperswitch-client-core/issues/224)) ([44c82f4](https://github.com/juspay/hyperswitch-client-core/commit/44c82f4fd18e954132634c88975530140a8e1519))
* added x-redirect-uri in headers ([#91](https://github.com/juspay/hyperswitch-client-core/issues/91)) ([132c714](https://github.com/juspay/hyperswitch-client-core/commit/132c714ad845af0d6a6e39f0e11a4d82e27aab4e))
* android webview sdk ([e1eb7b1](https://github.com/juspay/hyperswitch-client-core/commit/e1eb7b143ba655c4b8202ed773a2867a7bd13f1e))
* api-handler for saving new payment method ([#118](https://github.com/juspay/hyperswitch-client-core/issues/118)) ([1255653](https://github.com/juspay/hyperswitch-client-core/commit/125565341220b68194b1b861e15207abd99b6666))
* apple pay native view ([#24](https://github.com/juspay/hyperswitch-client-core/issues/24)) ([ce305c2](https://github.com/juspay/hyperswitch-client-core/commit/ce305c2c51aa10ce9b457c818b0f9fea492b8ac8))
* blik payment method ([#49](https://github.com/juspay/hyperswitch-client-core/issues/49)) ([2b345c7](https://github.com/juspay/hyperswitch-client-core/commit/2b345c784a0050c2a6efcbd981a4c7c0e5505e0b))
* displayDefaultSavedPaymentIcon prop added ([#22](https://github.com/juspay/hyperswitch-client-core/issues/22)) ([c283af3](https://github.com/juspay/hyperswitch-client-core/commit/c283af385b3e0b6765f7876fa64f9c1b5afb9894))
* googlePay button view ([5e10a05](https://github.com/juspay/hyperswitch-client-core/commit/5e10a05236fdbc75cb6111af3a3bc277f0e39055))
* header for platform added ([95134c3](https://github.com/juspay/hyperswitch-client-core/commit/95134c31ede8dd28c0b6d3377c3abf430b89def0))
* hot reloading for web ([#103](https://github.com/juspay/hyperswitch-client-core/issues/103)) ([09bca1e](https://github.com/juspay/hyperswitch-client-core/commit/09bca1e3734fed30c1a821a4aa1f9178b88d0519))
* moved countries and states to S3 ([#173](https://github.com/juspay/hyperswitch-client-core/issues/173)) ([8c8159f](https://github.com/juspay/hyperswitch-client-core/commit/8c8159f70e87874076895a97365a84c7ae63c838))
* new text wrapper and props for different text types are added ([#19](https://github.com/juspay/hyperswitch-client-core/issues/19)) ([25a457f](https://github.com/juspay/hyperswitch-client-core/commit/25a457f07dbd5567378b0b731e022de12878a4b3))
* plaid sdk pis flow ([#76](https://github.com/juspay/hyperswitch-client-core/issues/76)) ([39665f2](https://github.com/juspay/hyperswitch-client-core/commit/39665f20779944ac17491207bc51b17a8446cd45))
* platformButtons added ([#69](https://github.com/juspay/hyperswitch-client-core/issues/69)) ([3119d79](https://github.com/juspay/hyperswitch-client-core/commit/3119d79121318a286b3c19e2f3f64478646c8501))
* pmm add pm button ([#119](https://github.com/juspay/hyperswitch-client-core/issues/119)) ([db9a2b7](https://github.com/juspay/hyperswitch-client-core/commit/db9a2b73f38ee6b6e5792a0954476d71a32e594d))
* publish automation for android ([#140](https://github.com/juspay/hyperswitch-client-core/issues/140)) ([1820cbb](https://github.com/juspay/hyperswitch-client-core/commit/1820cbb44e681980fca609565df0662ad0f11849))
* router for payment method management ([#93](https://github.com/juspay/hyperswitch-client-core/issues/93)) ([149bd42](https://github.com/juspay/hyperswitch-client-core/commit/149bd42d4260966844ae81894fe53d5741ff6fd8))


### Reverts

* applepay-appearance-fix revert ([#66](https://github.com/juspay/hyperswitch-client-core/issues/66)) ([b0c1200](https://github.com/juspay/hyperswitch-client-core/commit/b0c1200349be35dc6e5e666e32807ca82d3611c9))

## 1.0.0 2024-04-26

- Initial release
