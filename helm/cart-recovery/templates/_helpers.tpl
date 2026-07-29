{{- define "cart-recovery.fullname" -}}{{ .Release.Name }}-cart-recovery{{- end -}}
{{- define "cart-recovery.labels" -}}app.kubernetes.io/name: cart-recovery{{- end -}}
{{- define "cart-recovery.selectorLabels" -}}app.kubernetes.io/name: cart-recovery{{- end -}}
