<template>
  <div class="modal is-active">
    <div class="modal-background"></div>
    <template v-if="$modal.step.value == 1">
      <div class="modal-card">
        <header class="modal-card-head">
          <p class="modal-card-title is-title-shrink">
            {{ $gettext("Send money") }} - 1/2
          </p>
          <button class="delete" aria-label="close" @click="close()"></button>
        </header>

        <RecipientSelector
          :currency="selectedBackend"
          :account="account"
          @clickRecipient="handleClickRecipient"
        />

        <footer class="modal-card-foot is-justify-content-flex-end">
          <!--  <button class="button is-success">Save changes</button>
        <button class="button">Cancel</button> -->
        </footer>
      </div>
    </template>
    <template v-if="$modal.step.value == 2 && selectedRecipient">
      <div
        class="modal-card"
        tabindex="0"
        @keyup.enter="submitCurrentOperation()"
      >
        <header class="modal-card-head">
          <span v-if="!transactionType" class="is-flex is-flex-shrink-0">
            <a class="mr-3 is-flex" @click="$modal.back()">
              <span class="icon has-text-white">
                <fa-icon icon="arrow-left" class="fa-lg" />
              </span>
            </a>
          </span>
          <p
            v-if="transactionType === 'adminCredit'"
            class="modal-card-title is-title-shrink"
          >
            {{ $gettext("Credit money") }}
          </p>
          <p v-else class="modal-card-title is-title-shrink">
            {{
              transactionType === "reconversion"
                ? $gettext("Money reconversion")
                : $gettext("Send money") + " - 2/2"
            }}
          </p>
          <button class="delete" aria-label="close" @click="close()"></button>
        </header>
        <section class="modal-card-body">
          <MoneyTransaction
            directionTransfer="send"
            :account="ownSelectedAccount"
            :selectedRecipient="selectedRecipient"
            :config="config"
            :parentErrors="errors"
            :transactionType="transactionType"
            @update:amount="(x) => ((amount = x), checkTransaction(true))"
            @update:senderMemo="
              (x) => ((senderMemo = x), checkTransaction(isValid))
            "
            @update:recipientMemo="
              (x) => ((recipientMemo = x), checkTransaction(isValid))
            "
            @update:isValid="checkTransaction"
            @change="
              (ev) => (ev ? null : ((isReady = false), (errors = false)))
            "
          />
          <div v-if="plannedTransactions.length > 1 && !isRecurrenceEnabled">
            <hr class="transaction-list-separator" />
            <h2 class="frame3-sub-title mt-3 mb-3">
              {{
                this.$gettext(
                  "Payment will be done in %{nbTransactions} transactions:",
                  { nbTransactions: plannedTransactions.length }
                )
              }}
            </h2>
            <TransactionItem
              v-for="transaction in plannedTransactions"
              :key="transaction"
              :transaction="transaction"
              mode="small"
            />
          </div>

          <!-- Recurrence options -->
          <RecurrenceOptions
            v-if="
              transactionType !== 'reconversion' && isRecurrentPaymentAllowed
            "
            v-model:enabled="isRecurrenceEnabled"
            v-model:interval="recurringInterval"
            v-model:ruleType="recurringRuleType"
            v-model:startDate="dateStart"
            v-model:endDate="dateEnd"
            :label="$gettext('Set up a recurring payment')"
          />
        </section>
        <footer
          class="
            modal-card-foot
            custom-modal-card-foot
            is-justify-content-flex-end
          "
        >
          <!-- Regular send button -->
          <button
            v-if="!isRecurrenceEnabled"
            class="button custom-button-modal has-text-weight-medium"
            id="send-money-button"
            @click="submitCurrentOperation()"
            :disabled="!isReady || checkOngoing > 0"
          >
            <span class="icon" v-if="checkOngoing > 0">
              <fa-icon icon="circle-notch" class="fa-lg refreshing" />
            </span>
            <span class="icon" v-else>
              <fa-icon icon="arrow-circle-up" class="fa-lg" />
            </span>
            <span>
              {{
                transactionType === "reconversion"
                  ? $gettext("Reconversion")
                  : $gettext("Send")
              }}
            </span>
          </button>
          <!-- Create recurrence payment button -->
          <button
            v-else
            class="button custom-button-modal has-text-weight-medium"
            id="create-recurrence-button"
            @click="submitCurrentOperation()"
            :disabled="!isRecurrenceReady"
          >
            <span class="icon">
              <fa-icon icon="sync" class="fa-lg" />
            </span>
            <span>{{ $gettext("Create recurrence payment") }}</span>
          </button>
        </footer>
      </div>
    </template>
  </div>
</template>
<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import { e as LokapiExc } from "@lokavaluto/lokapi-browser"
  import { makeUIProxyBackend } from "@/services/lokapiService"
  import { getRecipientFullName, getUserAccount } from "@/utils/account"
  import { getOwnWalletOfRecipient } from "@/utils/recipient"
  import MoneyTransaction from "./MoneyTransaction.vue"
  import TransactionItem from "./TransactionItem.vue"
  import RecurrenceOptions from "./RecurrenceOptions.vue"

  import { debounceMethod } from "@/utils/debounce"
  import applyDecorators from "@/utils/applyDecorators"
  import { showSpinnerMethod } from "@/utils/showSpinner"
  import RecipientSelector from "@/components/RecipientSelector.vue"

  @Options({
    name: "MoneyTransferModal",
    components: {
      MoneyTransaction,
      TransactionItem,
      RecipientSelector,
      RecurrenceOptions,
    },
    data() {
      return {
        selectedRecipient: null,
        ownSelectedAccount: null,
        amount: null,
        config: {},
        senderMemo: null,
        recipientMemo: null,
        errors: false,
        account: null,
        isValid: false,
        isReady: false,
        transactionType: null,
        // The recipient is another wallet of the user
        isOwnWalletRecipient: false,
        plannedTransactions: [],
        checkOngoing: 0,
        // Recurrence fields
        isRecurrenceEnabled: false,
        recurringRuleType: "monthly",
        recurringInterval: 1,
        dateStart: null,
        dateEnd: null,
      }
    },
    created() {
      const [opts] = this.$modal.args.value
      const account = getUserAccount(opts.account)

      this.account = account
      this.ownSelectedAccount = opts.account
      // No need to declare in data, no live mechanism required here
      this.selectedBackend = makeUIProxyBackend(
        account.parent,
        this.$gettext,
        account
      )
      this.prepareTransactionSignalHandler = null
    },
    mounted() {
      if (this.$modal.args.value[0]?.transactionType === "adminCredit") {
        this.transactionType = "adminCredit"
        this.toPaymentStage({
          recipient: this.$modal.args.value[0].recipient,
        })
      }

      if (this.$modal.args.value[0]?.transactionType === "reconversion") {
        this.transactionType = "reconversion"
        this.toPaymentStage({
          recipient: this.$modal.args.value[0].account.safeWalletRecipient,
        })
      }

      if (this.$modal.args.value[0]?.transactionType === "paymentRequest") {
        this.transactionType = "paymentRequest"
        this.senderMemo = this.$modal.args.value[0].config.senderMemo
        this.recipientMemo = this.$modal.args.value[0].config.recipientMemo
        this.toPaymentStage({
          recipient: this.$modal.args.value[0].recipient,
          ...this.$modal.args.value[0].config,
        })
      }
      ;(this.$el as HTMLElement).focus()
    },
    computed: {
      isRecurrentPaymentAllowed(): boolean {
        return (
          this.transactionType !== "paymentRequest" &&
          this.transactionType !== "adminCredit" &&
          !this.isOwnWalletRecipient &&
          this.ownSelectedAccount?.isPaymentRequestAllowed === true
        )
      },

      isRecurrenceReady(): boolean {
        return Boolean(
          this.isRecurrenceEnabled &&
            this.isValid &&
            this.amount > 0 &&
            this.recurringInterval > 0 &&
            this.recurringRuleType &&
            this.dateStart
        )
      },
    },
    methods: {
      handleClickRecipient(config: any): void {
        return this.toPaymentStage(config)
      },
      async toPaymentStage(config: any): Promise<void> {
        if (this.ownSelectedAccount.currencyId !== config.recipient.backendId) {
          this.$msg.error(
            this.$gettext(
              "The selected account and recipient must use the same currency."
            )
          )
          return
        }
        if (
          this.transactionType === "paymentRequest" &&
          this.$modal.args.value[0].paymentRequest?.senderWalletUri !==
            this.account.internalId
        ) {
          this.$msg.error(
            this.$gettext(
              "This payment request must be paid from its designated sender account."
            )
          )
          return
        }
        // An admin credit is signed by the issuing admin account, not by
        // the beneficiary account given to this modal.
        if (
          this.transactionType !== "adminCredit" &&
          config.recipient.fromUserAccount?.internalId !==
            this.account.internalId
        ) {
          this.$msg.error(
            this.$gettext(
              "This recipient can not be paid from the selected account."
            )
          )
          return
        }
        // A person can pay their other wallets, never the wallet
        // paying. Checked here for every way of
        // choosing a recipient: list, QR code, payment request. Neither
        // a credit by an administrator nor a reconversion is such a
        // payment: the safe wallet can belong to who reconverts.
        const ownWallet = !["adminCredit", "reconversion"].includes(
          this.transactionType
        )
          ? getOwnWalletOfRecipient(config.recipient, this.account)
          : null
        if (ownWallet?.internalId === this.account.internalId) {
          this.$msg.error(
            this.$gettext(
              "You can not transfer money to the wallet you are paying from"
            )
          )
          return
        }
        this.isOwnWalletRecipient = !!ownWallet

        this.selectedRecipient = config.recipient
        this.selectedRecipient.currencySymbol =
          await config.recipient.getSymbol()
        this.$modal.next()
        this.plannedTransactions = []
        this.errors = false
        this.isReady = false
        this.amount = config?.amount || null
        if (this.amount) this.checkTransaction()
        this.sendermemo = config?.senderMemo
        this.recipientMemo = config?.recipientMemo
        this.config = config
      },
      checkTransaction(isValid: boolean) {
        // No debounce, as here, the last check should superseed the formers, and
        // this is only a check.
        this.isReady = false
        if (this.prepareTransactionSignalHandler) {
          this.prepareTransactionSignalHandler.abort()
          this.prepareTransactionSignalHandler = null
        }
        if (
          !isValid ||
          this.errors ||
          this.amount == null ||
          this.amount === ""
        ) {
          this.isValid = false
          this.plannedTransactions = []
          return false
        }
        this.isValid = true
        this.plannedTransactions = []
        this.prepareTransactionSignalHandler = new AbortController()
        this._checkTransaction(
          this.amount,
          this.senderMemo,
          this.recipientMemo,
          this.prepareTransactionSignalHandler.signal
        )
      },
      _checkTransaction: applyDecorators(
        [
          showSpinnerMethod(function (this: any, isLoading: boolean) {
            if (isLoading) {
              this.checkOngoing++
            } else {
              this.checkOngoing--
            }
          }),
        ],
        async function (
          this: any,
          amount: any,
          senderMemo: string,
          recipientMemo: string,
          signal: AbortSignal
        ): Promise<boolean | any> {
          let txs

          if (
            this.transactionType === "adminCredit" &&
            this.selectedRecipient
          ) {
            try {
              txs = await this.selectedRecipient.preparePledge(
                this.amount,
                this.recipientMemo
              )
            } catch (err: any) {
              if (err?.name === "PermissionDenied") {
                this.errors = this.$gettext(
                  "The selected administrator wallet is not allowed to credit money."
                )
              } else {
                console.error("Credit preparation failed:", err)
                this.$msg.error(
                  this.$gettext(
                    "An unexpected issue occurred during the money credit." +
                      "We are sorry for the inconvenience.",
                    err
                  )
                )
              }
              this.isReady = false
              return false
            }
            this.plannedTransactions = txs
            this.isReady = true

            return
          }

          try {
            //preparePledge
            txs = await this.selectedRecipient.prepareTransfer(
              amount.toString(),
              senderMemo,
              recipientMemo,
              signal
            )
          } catch (err: any) {
            if (signal.aborted) return null
            if (err instanceof DOMException) {
              console.warn(
                `Recipient: Signal was not aborted but we got the exception`
              )
              return null
            }
            if (err instanceof LokapiExc.PrepareTransferException) {
              this.$msg.error(
                this.$gettext(
                  "An unexpected issue occurred while checking available funds. " +
                    "The transaction was not sent. We are sorry for the inconvenience."
                ) +
                  "<br/>" +
                  this.$gettext(
                    "You can try again. If the issue persists, " +
                      "please contact your administrator."
                  )
              )
              if (err.origException) {
                console.error("Backend exception:", err.origException)
              }
              return false
            }
            if (err instanceof LokapiExc.PrepareTransferInsufficientBalance) {
              this.errors = this.$gettext(
                "Insufficient balance. " +
                  "You only have %{ safeAmount } %{ currency } available to spend.",
                {
                  safeAmount: err.safeAmount,
                  currency: this.ownSelectedAccount.curr,
                }
              )
              return false
            }
            if (err instanceof LokapiExc.PrepareTransferUnsafeBalance) {
              this.errors = this.$gettext(
                "The last transactions were not yet all processed. " +
                  "To ensure that this payment can be sent, you need " +
                  "to wait for these pending transactions to be processed. " +
                  "This can take a few minutes. You can also lower your " +
                  "transaction amount underneath %{ realBal } %{ currency }. " +
                  "If the problem persists, please contact an administrator.",
                {
                  realBal: err.realBal,
                  currency: this.ownSelectedAccount.curr,
                }
              )
              return false
            }
            if (err instanceof LokapiExc.PrepareTransferUnsafeSplit) {
              if (err.origException === null) {
                this.errors = this.$gettext(
                  "The last transactions were not yet all processed. " +
                    "To ensure that this payment can be sent, you need " +
                    "to wait for these pending transactions to be processed. ",
                  {
                    safeAmount: err.safeAmount,
                    currency: this.ownSelectedAccount.curr,
                  }
                )
                return false
              } else {
                this.errors = this.$gettext(
                  "The last transactions were not yet all processed. " +
                    "To ensure that this payment can be sent, you need " +
                    "to wait for these pending transactions to be processed. " +
                    "This can take a few minutes. You can also lower your " +
                    "transaction amount underneath %{ safeAmount } %{ currency }. " +
                    "If the problem persists, please contact an administrator.",
                  {
                    safeAmount: err.safeAmount,
                    currency: this.ownSelectedAccount.curr,
                  }
                )
                return false
              }
            }
            if (err instanceof LokapiExc.RecipientWouldHitCmHighLimit) {
              this.errors = this.$gettext(
                "Recipient can not receive this much mutual currency unit. " +
                  "You can lower your transaction amount underneath " +
                  "%{ safeAmount } %{ currency } so-as to avoid recipient " +
                  "to reach its mutual currency unit limit. Otherwise, you'll " +
                  "need to get more reconvertible currency units to avoid relying " +
                  "on mutual currency units with this recipient.",
                {
                  safeAmount: err.safeAmount,
                  currency: this.ownSelectedAccount.curr,
                }
              )
              return false
            }
            this.errors = this.$gettext(
              "Unexpected error while checking transfer, " +
                "pleace contact your administrator."
            )
            throw err
          }
          if (!txs) {
            this.isReady = false
            return false
          }
          this.plannedTransactions = txs
          this.isReady = true
        }
      ),
      _executeTransaction: applyDecorators(
        [showSpinnerMethod(".modal-card-body")],
        async function (this: any): Promise<boolean | any> {
          let payments = []
          try {
            for (const tx of this.plannedTransactions) {
              payments.push(await tx.execute())
            }
          } catch (err: any) {
            if (err instanceof LokapiExc.PaymentConfirmationMissing) {
              this.$modal.args.value[0]?.refreshTransaction?.()
              this.$modal.args.value[0]?.refreshCurrency?.()
              this.close()
              this.$msg.warning(
                this.$gettext(
                  "The transaction was sent but no confirmation was received. "
                ) +
                  "<br/>" +
                  this.$gettext(
                    "Please make sure to double check in the transaction list " +
                      "if this transaction appears in the near future. "
                  ) +
                  "<br/>" +
                  this.$gettext(
                    "Contact your administrator if it fails to show up."
                  ),
                false
              )
              return false
            }
            if (err instanceof LokapiExc.InsufficientBalance) {
              this.errors = this.$gettext(
                "Transaction was refused due to insufficient balance"
              )
              return false
            }
            if (err instanceof LokapiExc.InactiveAccount) {
              this.$msg.error(
                this.$gettext("Target account is inactive.") +
                  "<br/>" +
                  this.$gettext("You can't send money to this account.")
              )
              return false
            }
            if (err.message === "User canceled the dialog box") {
              // A warning message should have already been sent
              return false
            }
            this.$msg.error(
              this.$gettext(
                "An unexpected issue occurred during the money transfer. " +
                  "We are sorry for the inconvenience."
              ) +
                "<br/>" +
                this.$gettext(
                  "You can try again. If the issue persists, " +
                    "please contact your administrator."
                )
            )

            console.error("Payment failed:", err)
            return false
          }
          return payments
        }
      ),
      sendTransaction: applyDecorators(
        [debounceMethod, showSpinnerMethod(".modal-card-body")],
        async function (this: any): Promise<void> {
          const payment = await this._executeTransaction()
          if (payment === false) return

          if (this.transactionType === "paymentRequest") {
            try {
              const transactionIds = payment.map(
                (transaction: any) => transaction.id
              )
              if (
                !transactionIds.length ||
                transactionIds.some((transactionId: string) => !transactionId)
              ) {
                throw new Error("A paid payment request requires a transaction")
              }
              await this.$modal.args.value[0].paymentRequest.markAsPaid(
                transactionIds.join(",")
              )
              this.$msg.success(
                this.$gettext("Payment request paid successfully")
              )
            } catch (err) {
              this.$msg.warning(
                this.$gettext(
                  "Payment completed but failed to update the request status. Please contact your administrator."
                )
              )
            }
          }

          this.$modal.args.value[0]?.refreshTransaction?.()
          this.$modal.args.value[0]?.refreshAccounts?.(true)
          this.$modal.args.value[0]?.refreshCurrency?.()
          this.close()

          await this.$modal.open("ConfirmPaymentModal", {
            transaction: payment,
            type:
              this.transactionType === "reconversion"
                ? "reconversion"
                : "paymentConfirmation",
            account: this.ownSelectedAccount,
          })
          if (
            !this.selectedRecipient.is_favorite &&
            this.transactionType !== "reconversion" &&
            // The user's own wallets are offered without being favorites
            !this.isOwnWalletRecipient
          ) {
            // The favorite is the wallet just paid: name it with its owner
            const name = getRecipientFullName(
              this.selectedRecipient,
              this.$gettext
            )
            let answer
            try {
              answer = await this.$dialog.show({
                title: this.$gettext("Add as favorite"),
                content: this.$gettext(
                  "Do you want to add %{ name } to your favorite list ?",
                  { name }
                ),
                buttons: [
                  { label: this.$gettext("Add"), id: "add" },
                  { label: this.$gettext("Later"), id: "later" },
                ],
              })
            } catch (err: any) {
              if (err.message === "User canceled the dialog box") {
                answer = "later"
              } else {
                throw err
              }
            }
            if (answer === "add") {
              await this.selectedRecipient.toggleFavorite()
              this.$msg.success(
                this.$gettext("%{ name } was added to your favorite list", {
                  name,
                })
              )
            }
          }
        }
      ),
      close() {
        this.searchName = ""
        this.amount = 0
        this.activeClass = 0
        this.$modal.close()
      },
      setFocus(refLabel: string) {
        this.$nextTick(() => {
          const ref = this.$refs[refLabel]
          ref.focus()
          ref.select()
        })
      },
      async submitCurrentOperation(): Promise<void> {
        if (this.isRecurrenceEnabled) {
          if (!this.isRecurrenceReady) return

          await this.openCreateRecurrenceModal()
          return
        }

        if (!this.isReady || this.checkOngoing > 0) return

        await this.sendTransaction()
      },
      async openCreateRecurrenceModal() {
        await this.$modal.open("RecurrentContractModal", {
          mode: "create",
          amount: this.amount,
          senderMemo: this.senderMemo,
          account: this.ownSelectedAccount,
          selectedRecipient: this.selectedRecipient,
          dateStart: this.dateStart,
          dateEnd: this.dateEnd,
          recurringRuleType: this.recurringRuleType,
          recurringInterval: this.recurringInterval,
          refreshTransaction: this.$modal.args.value[0].refreshTransaction,
          refreshAccounts: this.$modal.args.value[0].refreshAccounts,
        })
        this.close()
      },
    },
  })
  export default class MoneyTransferModal extends Vue {}
</script>
<style lang="scss" scoped>
  @import "@/assets/custom-variables";

  .button.action {
    white-space: normal;
    height: auto;
  }
  .modal-card-body {
    min-height: 120px;
  }
  .loader-container {
    position: relative;
    height: 80px;
  }
  .amount-currency-symbol {
    margin: auto;
    font-size: 1.25em;
    font-weight: bold;
    line-height: 1em;
    padding-bottom: calc(0.5em - 1px);
    padding-left: calc(0.75em - 1px);
    padding-right: calc(0.75em - 1px);
    padding-top: calc(0.5em - 1px);
  }
  hr.transaction-list-separator {
    margin-top: 0.2em;
    margin-bottom: 0.2em;
  }
  h2 {
    font-weight: 500;
  }
  .refreshing {
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
</style>
