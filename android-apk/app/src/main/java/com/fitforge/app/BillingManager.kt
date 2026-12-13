package com.fitforge.app

import android.app.Activity
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONObject

object BillingRules {
    const val SKU_MONTHLY = "fitforge_pro_monthly"
    const val SKU_YEARLY = "fitforge_pro_yearly"
    private val supported = setOf(SKU_MONTHLY, SKU_YEARLY)

    fun isSupportedSku(sku: String): Boolean = supported.contains(sku)

    fun needsAcknowledgement(purchaseState: Int, isAcknowledged: Boolean): Boolean {
        return purchaseState == Purchase.PurchaseState.PURCHASED && !isAcknowledged
    }

    fun shouldUnlockPurchase(purchaseState: Int, acknowledgedOk: Boolean): Boolean {
        return purchaseState == Purchase.PurchaseState.PURCHASED && acknowledgedOk
    }

    fun allowDebugProToggle(isDebugBuild: Boolean): Boolean = isDebugBuild
}

class BillingManager(
    private val activity: Activity,
    private val onResultJson: (String) -> Unit
) : PurchasesUpdatedListener {

    private var billingClient: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build()
        )
        .build()

    private var connected = false

    private fun ensureConnected(onReady: () -> Unit) {
        if (connected && billingClient.isReady) {
            onReady()
            return
        }
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    connected = true
                    onReady()
                } else {
                    emitError("Google Play Billing bağlantısı kurulamadı (${result.debugMessage}).")
                }
            }

            override fun onBillingServiceDisconnected() {
                connected = false
            }
        })
    }

    fun launchSubscription(productId: String, userId: String) {
        if (!BillingRules.isSupportedSku(productId)) {
            emitError("Desteklenmeyen abonelik ürünü.")
            return
        }
        ensureConnected {
            val productList = listOf(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()
            )
            val params = QueryProductDetailsParams.newBuilder().setProductList(productList).build()
            billingClient.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
                if (billingResult.responseCode != BillingClient.BillingResponseCode.OK || productDetailsList.isEmpty()) {
                    emitError("Google Play ürün bilgisi alınamadı (Play Console abonelik tanımı gerekli).")
                    return@queryProductDetailsAsync
                }
                val details = productDetailsList.first()
                val offerToken = details.subscriptionOfferDetails?.firstOrNull()?.offerToken
                if (offerToken.isNullOrBlank()) {
                    emitError("Aktif abonelik teklifi bulunamadı.")
                    return@queryProductDetailsAsync
                }
                val productParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details)
                    .setOfferToken(offerToken)
                    .build()

                val flowBuilder = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(listOf(productParams))
                if (userId.isNotBlank()) {
                    flowBuilder.setObfuscatedAccountId(userId)
                }

                activity.runOnUiThread {
                    val launchRes = billingClient.launchBillingFlow(activity, flowBuilder.build())
                    if (launchRes.responseCode != BillingClient.BillingResponseCode.OK) {
                        emitError("Ödeme penceresi açılamadı (${launchRes.debugMessage}).")
                    }
                }
            }
        }
    }

    fun restoreSubscriptions() {
        ensureConnected {
            val params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.SUBS)
                .build()
            billingClient.queryPurchasesAsync(params) { result, purchases ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    emitError("Satın almalar sorgulanamadı.")
                    return@queryPurchasesAsync
                }
                val active = purchases.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED }
                if (active == null) {
                    emitError("Aktif FitForge Pro aboneliği bulunamadı.")
                } else {
                    handlePurchased(active)
                }
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                val p = purchases?.firstOrNull()
                if (p != null) handlePurchased(p) else emitError("Satın alma verisi alınamadı.")
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> {
                val json = JSONObject().put("ok", false).put("cancelled", true).put("error", "Satın alma iptal edildi.")
                onResultJson(json.toString())
            }
            else -> emitError("Ödeme hatası (${result.debugMessage}).")
        }
    }

    private fun handlePurchased(purchase: Purchase) {
        val productId = purchase.products.firstOrNull().orEmpty()
        if (purchase.purchaseState == Purchase.PurchaseState.PENDING) {
            emitError("Ödemeniz Google Play tarafından onay bekliyor. Onaylandığında Pro otomatik açılacaktır.")
            return
        }
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) {
            emitError("Satın alma tamamlanmadı.")
            return
        }
        if (BillingRules.needsAcknowledgement(purchase.purchaseState, purchase.isAcknowledged)) {
            val ackParams = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.purchaseToken)
                .build()
            billingClient.acknowledgePurchase(ackParams) { ackRes ->
                val ackOk = ackRes.responseCode == BillingClient.BillingResponseCode.OK
                if (BillingRules.shouldUnlockPurchase(purchase.purchaseState, ackOk)) {
                    emitSuccess(productId, purchase.purchaseToken, true)
                } else {
                    emitError("Google Play satın alma onayı tamamlanamadı (${ackRes.debugMessage}). Lütfen Satın Almaları Geri Yükle'yi deneyin.")
                }
            }
        } else if (BillingRules.shouldUnlockPurchase(purchase.purchaseState, purchase.isAcknowledged)) {
            emitSuccess(productId, purchase.purchaseToken, true)
        } else {
            emitError("Satın alma doğrulaması tamamlanamadı.")
        }
    }

    fun settleExistingPurchasesSilently() {
        ensureConnected {
            val params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.SUBS)
                .build()
            billingClient.queryPurchasesAsync(params) { result, purchases ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) return@queryPurchasesAsync
                purchases.filter { BillingRules.needsAcknowledgement(it.purchaseState, it.isAcknowledged) }
                    .forEach { p ->
                        val ackParams = AcknowledgePurchaseParams.newBuilder()
                            .setPurchaseToken(p.purchaseToken)
                            .build()
                        billingClient.acknowledgePurchase(ackParams) { _ -> }
                    }
            }
        }
    }

    private fun emitSuccess(productId: String, token: String, acknowledged: Boolean) {
        val json = JSONObject()
            .put("ok", true)
            .put("productId", productId)
            .put("purchaseToken", token)
            .put("acknowledged", acknowledged)
        onResultJson(json.toString())
    }

    private fun emitError(message: String) {
        val json = JSONObject().put("ok", false).put("error", message)
        onResultJson(json.toString())
    }

    fun destroy() {
        if (billingClient.isReady) billingClient.endConnection()
    }
}
